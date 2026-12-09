"""
Application Layer (Section 3.1.2) for Dairy Connect.
Handles routing, session authentication, role-based access control (Owner & Pegawai),
REST API communication with the AI Inference Service Layer, and serving the Presentation Layer.
"""

import os
import json
from datetime import datetime
from functools import wraps
from flask import Flask, jsonify, request, render_template, session
from flask_cors import CORS
from werkzeug.security import check_password_hash, generate_password_hash

from database import get_connection, init_db
from ml_service.inference import predict_mastitis, get_model_metrics

app = Flask(__name__, template_folder="templates", static_folder="static")
app.secret_key = os.environ.get("DAIRY_CONNECT_SECRET", "dairy-connect-unej-2026-secret")

# Izinkan akses dari Live Server (5500) maupun origin lain di development
CORS(app, supports_credentials=True, origins=[
    "http://127.0.0.1:5500",
    "http://localhost:5500",
    "http://127.0.0.1:5000",
    "http://localhost:5000",
])

# Inisialisasi DB selalu saat modul dimuat (bukan hanya saat __main__)
init_db()

SYMPTOM_LABELS = {
    "demam_tinggi": "Demam tinggi",
    "produksi_susu_turun": "Produksi susu menurun",
    "nafsu_makan_berkurang": "Nafsu makan berkurang",
    "pembengkakan_ambing": "Pembengkakan ambing",
    "lemas": "Lemas / lesu",
    "diare": "Diare / feses encer",
    "mata_berair": "Mata berair / kemerahan",
    "batuk": "Batuk berulang",
    "luka_fisik": "Luka fisik",
    "pernapasan_tidak_normal": "Pernapasan tidak normal",
}


def login_required(f):
    @wraps(f)
    def decorated(*args, **kwargs):
        if "user_id" not in session:
            return jsonify({"error": "Silakan masuk terlebih dahulu."}), 401
        return f(*args, **kwargs)
    return decorated


def owner_required(f):
    @wraps(f)
    def decorated(*args, **kwargs):
        if "user_id" not in session:
            return jsonify({"error": "Silakan masuk terlebih dahulu."}), 401
        if session.get("user_role") != "owner":
            return jsonify({"error": "Akses ditolak. Fitur ini khusus Owner."}), 403
        return f(*args, **kwargs)
    return decorated


def _row_to_dict(row):
    return dict(row) if row else None


@app.route("/")
def index():
    return app.send_static_file("index.html")


@app.route("/api/health", methods=["GET"])
def health_check():
    return jsonify({"status": "ok", "service": "Dairy Connect API", "metrics": get_model_metrics()})


@app.route("/api/login", methods=["POST"])
def login():
    data = request.get_json(silent=True) or {}
    quick_role = data.get("quick_role")
    email = (data.get("email") or "").strip().lower()
    password = data.get("password") or ""

    conn = get_connection()
    user = None

    if quick_role in ("owner", "pegawai"):
        user = conn.execute(
            "SELECT * FROM users WHERE role = ? ORDER BY id ASC LIMIT 1", (quick_role,)
        ).fetchone()
    else:
        if not email or not password:
            conn.close()
            return jsonify({"error": "Email dan kata sandi wajib diisi."}), 400
        user = conn.execute("SELECT * FROM users WHERE lower(email) = ?", (email,)).fetchone()
        if not user or not check_password_hash(user["password_hash"], password):
            conn.close()
            return jsonify({"error": "Email atau kata sandi tidak sesuai."}), 401

    conn.close()
    if not user:
        return jsonify({"error": "Akun tidak ditemukan."}), 404

    session["user_id"] = user["id"]
    session["user_name"] = user["name"]
    session["user_email"] = user["email"]
    session["user_role"] = user["role"]
    session["user_role_label"] = user["role_label"]

    return jsonify({
        "user": {
            "id": user["id"],
            "name": user["name"],
            "email": user["email"],
            "role": user["role"],
            "role_label": user["role_label"],
            "phone": user["phone"],
            "farm_name": user["farm_name"],
        }
    })


@app.route("/api/logout", methods=["POST"])
def logout():
    session.clear()
    return jsonify({"message": "Berhasil keluar."})


@app.route("/api/me", methods=["GET"])
def get_me():
    if "user_id" not in session:
        return jsonify({"user": None})
    conn = get_connection()
    user = conn.execute(
        "SELECT id, name, email, role, role_label, phone, farm_name FROM users WHERE id = ?",
        (session["user_id"],),
    ).fetchone()
    conn.close()
    return jsonify({"user": _row_to_dict(user)})


@app.route("/api/dashboard", methods=["GET"])
@login_required
def get_dashboard():
    conn = get_connection()
    exams = [dict(r) for r in conn.execute("SELECT * FROM examinations ORDER BY id DESC").fetchall()]
    cows = [dict(r) for r in conn.execute("SELECT * FROM cows ORDER BY cow_code ASC").fetchall()]
    conn.close()

    for ex in exams:
        ex["symptoms"] = json.loads(ex.get("symptoms_json") or "[]")
        ex["recommendation_steps"] = json.loads(ex.get("recommendation_steps_json") or "[]")

    menunggu = sum(1 for e in exams if e["ai_status"] == "Menunggu")
    disetujui = sum(1 for e in exams if e["ai_status"] == "Disetujui")
    selesai = sum(1 for e in exams if e["ai_status"] == "Selesai")
    ditolak = sum(1 for e in exams if e["ai_status"] == "Ditolak")

    attention_cows = [c for c in cows if c["current_status"] == "Mastitis"]
    priority_cow = attention_cows[0] if attention_cows else (cows[0] if cows else None)

    return jsonify({
        "stats": {
            "total_rekomendasi": len(exams),
            "menunggu_verifikasi": menunggu,
            "perawatan_aktif": disetujui,
            "disetujui": disetujui,
            "selesai": selesai,
            "ditolak": ditolak,
            "total_sapi": len(cows),
            "sapi_sehat": sum(1 for c in cows if c["current_status"] == "Sehat"),
        },
        "priority_cow": priority_cow,
        "recent_examinations": exams[:8],
        "model_metrics": get_model_metrics(),
    })


@app.route("/api/cows", methods=["GET"])
@login_required
def list_cows():
    conn = get_connection()
    cows = [dict(r) for r in conn.execute("SELECT * FROM cows ORDER BY cow_code ASC").fetchall()]
    conn.close()
    return jsonify({"cows": cows})


@app.route("/api/cows", methods=["POST"])
@login_required
def create_cow():
    if session.get("user_role") not in ("owner", "pegawai"):
        return jsonify({"error": "Akses ditolak. Hanya Owner dan Peternak yang dapat menambahkan sapi."}), 403
    data = request.get_json(silent=True) or {}
    cow_code = (data.get("cow_code") or "").strip().upper()
    name = (data.get("name") or "").strip()
    breed = (data.get("breed") or "FH - Fries Holland").strip()
    birth_date = (data.get("birth_date") or "").strip()
    owner_name = (data.get("owner_name") or session.get("user_name") or "Dias").strip()
    milk_yield = float(data.get("milk_yield_liters") or 20.0)

    if not cow_code or not name or not birth_date:
        return jsonify({"error": "Kode sapi, nama, dan tanggal lahir wajib diisi."}), 400

    conn = get_connection()
    try:
        cur = conn.cursor()
        cur.execute(
            """
            INSERT INTO cows (cow_code, name, breed, birth_date, owner_name, current_status, last_checked, milk_yield_liters)
            VALUES (?, ?, ?, ?, ?, 'Sehat', '-', ?)
            """,
            (cow_code, name, breed, birth_date, owner_name, milk_yield),
        )
        conn.commit()
        new_id = cur.lastrowid
        cow = dict(conn.execute("SELECT * FROM cows WHERE id = ?", (new_id,)).fetchone())
        conn.close()
        return jsonify({"cow": cow}), 201
    except Exception as exc:
        conn.close()
        return jsonify({"error": f"Gagal menambah data sapi: {str(exc)}"}), 400


@app.route("/api/cows/<int:cow_id>", methods=["PUT"])
@owner_required
def update_cow(cow_id):
    data = request.get_json(silent=True) or {}
    conn = get_connection()
    existing = conn.execute("SELECT * FROM cows WHERE id = ?", (cow_id,)).fetchone()
    if not existing:
        conn.close()
        return jsonify({"error": "Data sapi tidak ditemukan."}), 404

    name = (data.get("name") or existing["name"]).strip()
    breed = (data.get("breed") or existing["breed"]).strip()
    birth_date = (data.get("birth_date") or existing["birth_date"]).strip()
    owner_name = (data.get("owner_name") or existing["owner_name"]).strip()
    current_status = (data.get("current_status") or existing["current_status"]).strip()
    milk_yield = float(data.get("milk_yield_liters", existing["milk_yield_liters"]))

    conn.execute(
        """
        UPDATE cows
        SET name = ?, breed = ?, birth_date = ?, owner_name = ?, current_status = ?, milk_yield_liters = ?
        WHERE id = ?
        """,
        (name, breed, birth_date, owner_name, current_status, milk_yield, cow_id),
    )
    conn.commit()
    updated = dict(conn.execute("SELECT * FROM cows WHERE id = ?", (cow_id,)).fetchone())
    conn.close()
    return jsonify({"cow": updated})


@app.route("/api/cows/<int:cow_id>", methods=["DELETE"])
@owner_required
def delete_cow(cow_id):
    conn = get_connection()
    existing = conn.execute("SELECT * FROM cows WHERE id = ?", (cow_id,)).fetchone()
    if not existing:
        conn.close()
        return jsonify({"error": "Data sapi tidak ditemukan."}), 404
    conn.execute("DELETE FROM examinations WHERE cow_id = ?", (cow_id,))
    conn.execute("DELETE FROM cows WHERE id = ?", (cow_id,))
    conn.commit()
    conn.close()
    return jsonify({"message": "Data sapi berhasil dihapus."})


@app.route("/api/examinations", methods=["GET"])
@login_required
def list_examinations():
    search = (request.args.get("q") or "").strip().lower()
    status_filter = (request.args.get("status") or "").strip()

    conn = get_connection()
    rows = [
        dict(r)
        for r in conn.execute("""
            SELECT *
            FROM examinations
            WHERE archived_at IS NULL
            ORDER BY id DESC
        """).fetchall()
    ]
    conn.close()

    results = []
    for row in rows:
        row["symptoms"] = json.loads(row.get("symptoms_json") or "[]")
        row["recommendation_steps"] = json.loads(row.get("recommendation_steps_json") or "[]")
        if status_filter and row["ai_status"] != status_filter:
            continue
        if search:
            haystack = f"{row['cow_code']} {row['cow_name']} {row['symptoms_summary']} {row['recommendation_summary']}".lower()
            if search not in haystack:
                continue
        results.append(row)

    return jsonify({"examinations": results})


@app.route("/api/examinations", methods=["POST"])
@login_required
def create_examination():
    data = request.get_json(silent=True) or {}
    cow_id = data.get("cow_id")
    exam_date = (data.get("exam_date") or datetime.now().strftime("%Y-%m-%d")).strip()
    symptoms_list = data.get("symptoms") or []
    notes = (data.get("notes") or "").strip()

    if not cow_id:
        return jsonify({"error": "Pilih sapi terlebih dahulu."}), 400

    if session.get("user_role") != "pegawai":
        return jsonify({"error": "Akses ditolak. Hanya Peternak yang dapat menambah pemeriksaan."}), 403

    conn = get_connection()
    cow = conn.execute("SELECT * FROM cows WHERE id = ?", (cow_id,)).fetchone()
    if not cow:
        conn.close()
        return jsonify({"error": "Data sapi tidak ditemukan."}), 404

    # Build symptom flags
    symptom_flags = {key: (1 if key in symptoms_list else 0) for key in SYMPTOM_LABELS}

    # Milk physicochemical parameters (6 fitur tanpa Day)
    auto_milk = data.get("auto_milk_params", True)

    if auto_milk:
        mastitis_signals = (
            symptom_flags["pembengkakan_ambing"] * 2
            + symptom_flags["demam_tinggi"] * 1.5
            + symptom_flags["produksi_susu_turun"] * 1.5
            + symptom_flags["nafsu_makan_berkurang"] * 0.5
            + symptom_flags["lemas"] * 0.5
        )
        if mastitis_signals >= 3:
            ph_susu, suhu_susu, konduktivitas, sel_somatik, milk_yield, clotting = 7.11, 38.05, 6.78, 598, 9.35, 1
        elif mastitis_signals >= 1.5:
            ph_susu, suhu_susu, konduktivitas, sel_somatik, milk_yield, clotting = 6.98, 37.6, 6.25, 480, 11.5, 1
        else:
            ph_susu, suhu_susu, konduktivitas, sel_somatik, milk_yield, clotting = 6.65, 35.54, 4.69, 148, float(cow["milk_yield_liters"] or 20.15), 0
    else:
        required_fields = [
            "ph_susu",
            "suhu_susu",
            "konduktivitas_listrik",
            "sel_somatik",
            "milk_yield",
            "clotting",
        ]
        if (
            any(data.get(f) is None or data.get(f) == "" for f in required_fields)
            or not (data.get("exam_date") or "").strip()
        ):
            conn.close()
            return jsonify({"error": "Semua field pemeriksaan wajib diisi."}), 400
        ph_susu = float(data["ph_susu"])
        suhu_susu = float(data["suhu_susu"])
        konduktivitas = float(data["konduktivitas_listrik"])
        sel_somatik = int(float(data["sel_somatik"]))
        milk_yield = float(data["milk_yield"])
        clotting = int(bool(data["clotting"]))

    selected_labels = [SYMPTOM_LABELS[k] for k in symptoms_list if k in SYMPTOM_LABELS]
    symptoms_summary = ", ".join(selected_labels[:3])
    if len(selected_labels) > 3:
        symptoms_summary += f" (+{len(selected_labels) - 3} lainnya)"
    if not symptoms_summary:
        symptoms_summary = "Pemeriksaan rutin (tidak ada gejala)"

    cur = conn.cursor()
    cur.execute(
        """
        INSERT INTO examinations (
            cow_id, cow_code, cow_name, examined_by, exam_date,
            symptoms_json, symptoms_summary, ph_susu, suhu_susu,
            konduktivitas_listrik, sel_somatik, notes, exam_status,
            ai_prediction, ai_label, confidence_score, severity,
            recommendation_summary, recommendation_steps_json,
            ai_status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            cow["id"],
            cow["cow_code"],
            cow["name"],
            session.get("user_name", "Pegawai"),
            exam_date,
            json.dumps(symptoms_list),
            symptoms_summary,
            ph_susu,
            suhu_susu,
            konduktivitas,
            sel_somatik,
            notes,
            "Tersimpan",
            -1,
            "Belum Dideteksi",
            0,
            "-",
            "Menunggu deteksi oleh perawat",
            json.dumps([]),
            "Menunggu Deteksi",
        ),
    )
    exam_id = cur.lastrowid

    conn.execute(
        "UPDATE cows SET last_checked = ? WHERE id = ?",
        (exam_date, cow["id"]),
    )
    conn.commit()

    created = dict(conn.execute("SELECT * FROM examinations WHERE id = ?", (exam_id,)).fetchone())
    conn.close()
    created["symptoms"] = json.loads(created["symptoms_json"])
    created["recommendation_steps"] = json.loads(created["recommendation_steps_json"])

    return jsonify({"examination": created}), 201


@app.route("/api/examinations/<int:exam_id>/detect", methods=["POST"])
@login_required
def detect_examination(exam_id):
    if session.get("user_role") != "perawat":
        return jsonify({"error": "Akses ditolak. Hanya Perawat yang dapat melakukan deteksi."}), 403

    conn = get_connection()
    exam = conn.execute("SELECT * FROM examinations WHERE id = ?", (exam_id,)).fetchone()
    if not exam:
        conn.close()
        return jsonify({"error": "Data pemeriksaan tidak ditemukan."}), 404

    cow = conn.execute("SELECT * FROM cows WHERE id = ?", (exam["cow_id"],)).fetchone()
    symptoms_list = json.loads(exam["symptoms_json"] or "[]")
    symptom_flags = {key: (1 if key in symptoms_list else 0) for key in SYMPTOM_LABELS}

    ai_payload = {
        **symptom_flags,
        "Milk_Temperature": float(exam["suhu_susu"]),
        "Milk_pH": float(exam["ph_susu"]),
        "Milk_Conductivity": float(exam["konduktivitas_listrik"]),
        "Somatic_Cell_Count": int(exam["sel_somatik"]),
        "Milk_Yield": float(cow["milk_yield_liters"] if cow else 20.0),
        "Clotting": 0,
    }
    ai_result = predict_mastitis(ai_payload)
    new_cow_status = "Mastitis" if ai_result["prediction"] == 1 else "Sehat"
    new_ai_status = "Dalam Perawatan" if ai_result["prediction"] == 1 else "Selesai"

    conn.execute(
        """
        UPDATE examinations
        SET exam_status = 'Terdeteksi',
            ai_prediction = ?,
            ai_label = ?,
            confidence_score = ?,
            severity = ?,
            recommendation_summary = ?,
            recommendation_steps_json = ?,
            ai_status = ?
        WHERE id = ?
        """,
        (
            ai_result["prediction"],
            ai_result["label"],
            ai_result["confidence_score"],
            ai_result["severity"],
            ai_result["recommendation_summary"],
            json.dumps(ai_result["recommendation_steps"]),
            new_ai_status,
            exam_id,
        ),
    )
    if cow:
        conn.execute(
            "UPDATE cows SET current_status = ? WHERE id = ?",
            (new_cow_status, cow["id"]),
        )
    conn.commit()

    updated = dict(conn.execute("SELECT * FROM examinations WHERE id = ?", (exam_id,)).fetchone())
    conn.close()
    updated["symptoms"] = json.loads(updated["symptoms_json"])
    updated["recommendation_steps"] = json.loads(updated["recommendation_steps_json"])

    return jsonify({"examination": updated, "ai_result": ai_result})


@app.route("/api/examinations/<int:exam_id>/status", methods=["PATCH"])
def update_examination_status(exam_id):
    data = request.get_json(silent=True) or {}
    new_status = (data.get("ai_status") or "").strip()
    rejection_reason = (data.get("rejection_reason") or "").strip()

    conn = get_connection()
    exam = conn.execute("SELECT * FROM examinations WHERE id = ?", (exam_id,)).fetchone()
    if not exam:
        conn.close()
        return jsonify({"error": "Data pemeriksaan tidak ditemukan."}), 404

    exam_status = "Diproses" if new_status == "Disetujui" else ("Selesai" if new_status in ("Selesai", "Ditolak") else "Terkirim")
    cow_status = "Mastitis" if new_status == "Disetujui" else "Sehat"

    conn.execute(
        """
        UPDATE examinations
        SET ai_status = ?, exam_status = ?, rejection_reason = ?, verified_by = ?
        WHERE id = ?
        """,
        (new_status, exam_status, rejection_reason, session.get("user_name", "Owner"), exam_id),
    )
    conn.execute("UPDATE cows SET current_status = ? WHERE id = ?", (cow_status, exam["cow_id"]))
    conn.commit()
    updated = dict(conn.execute("SELECT * FROM examinations WHERE id = ?", (exam_id,)).fetchone())
    conn.close()
    updated["symptoms"] = json.loads(updated["symptoms_json"])
    updated["recommendation_steps"] = json.loads(updated["recommendation_steps_json"])
    return jsonify({"examination": updated})


# ==========================================================
# ARSIP PEMERIKSAAN DAN DETEKSI MASTITIS (KHUSUS OWNER)
# ==========================================================

@app.route("/api/examinations/archived", methods=["GET"])
@owner_required
def list_archived_examinations():
    conn = get_connection()

    rows = conn.execute("""
        SELECT *
        FROM examinations
        WHERE archived_at IS NOT NULL
        ORDER BY archived_at DESC
    """).fetchall()

    conn.close()

    results = []
    for row in rows:
        item = dict(row)
        item["symptoms"] = json.loads(item.get("symptoms_json") or "[]")
        item["recommendation_steps"] = json.loads(
            item.get("recommendation_steps_json") or "[]"
        )
        results.append(item)

    return jsonify({"examinations": results})


@app.route("/api/examinations/<int:exam_id>/archive", methods=["PATCH"])
@owner_required
def archive_examination(exam_id):
    conn = get_connection()

    exam = conn.execute(
        "SELECT id, archived_at FROM examinations WHERE id = ?",
        (exam_id,)
    ).fetchone()

    if not exam:
        conn.close()
        return jsonify({"error": "Data pemeriksaan tidak ditemukan."}), 404

    if exam["archived_at"] is not None:
        conn.close()
        return jsonify({"error": "Data sudah diarsipkan."}), 400

    conn.execute("""
        UPDATE examinations
        SET archived_at = CURRENT_TIMESTAMP
        WHERE id = ?
    """, (exam_id,))

    conn.commit()
    conn.close()

    return jsonify({"message": "Data berhasil diarsipkan."})


@app.route("/api/examinations/<int:exam_id>/restore", methods=["PATCH"])
@owner_required
def restore_examination(exam_id):
    conn = get_connection()

    exam = conn.execute(
        "SELECT id, archived_at FROM examinations WHERE id = ?",
        (exam_id,)
    ).fetchone()

    if not exam:
        conn.close()
        return jsonify({"error": "Data pemeriksaan tidak ditemukan."}), 404

    if exam["archived_at"] is None:
        conn.close()
        return jsonify({"error": "Data belum diarsipkan."}), 400

    conn.execute("""
        UPDATE examinations
        SET archived_at = NULL
        WHERE id = ?
    """, (exam_id,))

    conn.commit()
    conn.close()

    return jsonify({"message": "Data berhasil dipulihkan."})


@app.route("/api/users", methods=["GET"])
@owner_required
def list_users():
    conn = get_connection()
    users = [
        dict(r)
        for r in conn.execute(
            "SELECT id, name, email, role, role_label, phone, farm_name, created_at FROM users ORDER BY id ASC"
        ).fetchall()
    ]
    conn.close()
    return jsonify({"users": users})


@app.route("/api/users", methods=["POST"])
@owner_required
def create_user():
    data = request.get_json(silent=True) or {}
    name = (data.get("name") or "").strip()
    email = (data.get("email") or "").strip().lower()
    password = data.get("password") or "pegawai123"
    role = data.get("role") if data.get("role") in ("owner", "perawat", "pegawai") else "pegawai"

    role_labels = {
        "owner": "Owner",
        "perawat": "Perawat",
        "pegawai": "Peternak"
    }
    role_label = (data.get("role_label") or role_labels[role]).strip()
    phone = (data.get("phone") or "").strip()
    farm_name = (data.get("farm_name") or "Peternakan Dairy Connect Jember").strip()

    if not name or not email:
        return jsonify({"error": "Nama dan email wajib diisi."}), 400

    conn = get_connection()
    try:
        cur = conn.cursor()
        cur.execute(
            """
            INSERT INTO users (name, email, password_hash, role, role_label, phone, farm_name)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (name, email, generate_password_hash(password), role, role_label, phone, farm_name),
        )
        conn.commit()
        new_id = cur.lastrowid
        user = dict(
            conn.execute(
                "SELECT id, name, email, role, role_label, phone, farm_name, created_at FROM users WHERE id = ?",
                (new_id,),
            ).fetchone()
        )
        conn.close()
        return jsonify({"user": user}), 201
    except Exception as exc:
        conn.close()
        return jsonify({"error": f"Gagal menambah akun: {str(exc)}"}), 400


@app.route("/api/users/<int:user_id>", methods=["PUT"])
@login_required
def update_user(user_id):
    if session.get("user_role") != "owner" and session.get("user_id") != user_id:
        return jsonify({"error": "Akses ditolak."}), 403

    data = request.get_json(silent=True) or {}
    conn = get_connection()
    existing = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
    if not existing:
        conn.close()
        return jsonify({"error": "Akun tidak ditemukan."}), 404

    name = (data.get("name") or existing["name"]).strip()
    phone = (data.get("phone") if data.get("phone") is not None else existing["phone"]).strip()
    farm_name = (data.get("farm_name") or existing["farm_name"]).strip()
    role = existing["role"]
    role_label = existing["role_label"]
    if session.get("user_role") == "owner" and data.get("role") in ("owner", "perawat", "pegawai"):
        role = data["role"]

    role_labels = {
        "owner": "Owner",
        "perawat": "Perawat",
        "pegawai": "Peternak"
    }

    role_label = (data.get("role_label") or role_labels[role]).strip()

    conn.execute(
        "UPDATE users SET name = ?, phone = ?, farm_name = ?, role = ?, role_label = ? WHERE id = ?",
        (name, phone, farm_name, role, role_label, user_id),
    )
    conn.commit()
    updated = dict(
        conn.execute(
            "SELECT id, name, email, role, role_label, phone, farm_name, created_at FROM users WHERE id = ?",
            (user_id,),
        ).fetchone()
    )
    conn.close()

    if session.get("user_id") == user_id:
        session["user_name"] = updated["name"]
        session["user_role"] = updated["role"]
        session["user_role_label"] = updated["role_label"]

    return jsonify({"user": updated})


if __name__ == "__main__":
    init_db()
    app.run(host="127.0.0.1", port=5000, debug=False)