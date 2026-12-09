"""
Data Layer (Section 3.1.4): SQLite database for users, cows, examinations, and AI recommendations.
"""

import os
import json
import sqlite3
from werkzeug.security import generate_password_hash

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DB_PATH = os.path.join(BASE_DIR, "dairy_connect.db")


def get_connection():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def init_db():
    conn = get_connection()
    cur = conn.cursor()

    cur.execute("""
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            email TEXT UNIQUE NOT NULL,
            password_hash TEXT NOT NULL,
            role TEXT NOT NULL CHECK(role IN ('owner', 'perawat', 'pegawai')),
            role_label TEXT NOT NULL,
            phone TEXT DEFAULT '',
            farm_name TEXT DEFAULT 'Peternakan Dairy Connect Jember',
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    """)

    
    # Migrasi role users: menambahkan role perawat
    table_info = cur.execute(
        "SELECT sql FROM sqlite_master WHERE type='table' AND name='users'"
    ).fetchone()

    if table_info and "'perawat'" not in table_info["sql"]:
        cur.execute("""
            CREATE TABLE users_new (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                email TEXT UNIQUE NOT NULL,
                password_hash TEXT NOT NULL,
                role TEXT NOT NULL CHECK(role IN ('owner', 'perawat', 'pegawai')),
                role_label TEXT NOT NULL,
                phone TEXT DEFAULT '',
                farm_name TEXT DEFAULT 'Peternakan Maju Jaya',
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        """)

        cur.execute("""
            INSERT INTO users_new
            (id, name, email, password_hash, role, role_label,
             phone, farm_name, created_at)
            SELECT id, name, email, password_hash, role, role_label,
                   phone, farm_name, created_at
            FROM users
        """)

        cur.execute("DROP TABLE users")
        cur.execute("ALTER TABLE users_new RENAME TO users")

    cur.execute("""
        CREATE TABLE IF NOT EXISTS cows (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            cow_code TEXT UNIQUE NOT NULL,
            name TEXT NOT NULL,
            breed TEXT NOT NULL,
            birth_date TEXT NOT NULL,
            owner_name TEXT NOT NULL,
            current_status TEXT NOT NULL DEFAULT 'Sehat',
            last_checked TEXT DEFAULT '-',
            milk_yield_liters REAL DEFAULT 20.0
        )
    """)

    cur.execute("""
        CREATE TABLE IF NOT EXISTS examinations (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            cow_id INTEGER NOT NULL,
            cow_code TEXT NOT NULL,
            cow_name TEXT NOT NULL,
            examined_by TEXT NOT NULL,
            exam_date TEXT NOT NULL,
            symptoms_json TEXT NOT NULL,
            symptoms_summary TEXT NOT NULL,
            ph_susu REAL DEFAULT 6.65,
            suhu_susu REAL DEFAULT 38.2,
            konduktivitas_listrik REAL DEFAULT 4.5,
            sel_somatik INTEGER DEFAULT 140,
            milk_yield REAL DEFAULT 20.0,
            clotting INTEGER NOT NULL DEFAULT 0,
            notes TEXT DEFAULT '',
            exam_status TEXT NOT NULL DEFAULT 'Terkirim',
            ai_prediction INTEGER NOT NULL DEFAULT 0,
            ai_label TEXT NOT NULL,
            confidence_score REAL NOT NULL,
            severity TEXT NOT NULL,
            recommendation_summary TEXT NOT NULL,
            recommendation_steps_json TEXT NOT NULL,
            ai_status TEXT NOT NULL DEFAULT 'Menunggu',
            rejection_reason TEXT DEFAULT '',
            verified_by TEXT DEFAULT '',
            archived_at TIMESTAMP DEFAULT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY(cow_id) REFERENCES cows(id)
        )
    """)
    
        # Migrasi: menambahkan kolom arsip jika belum tersedia
    exam_columns = [
        row["name"]
        for row in cur.execute("PRAGMA table_info(examinations)").fetchall()
    ]

    if "archived_at" not in exam_columns:
        cur.execute("""
            ALTER TABLE examinations
            ADD COLUMN archived_at TIMESTAMP DEFAULT NULL
        """)
    if "milk_yield" not in exam_columns:
        cur.execute("""
            ALTER TABLE examinations
            ADD COLUMN milk_yield REAL DEFAULT 20.0
        """)
    if "clotting" not in exam_columns:
        cur.execute("""
            ALTER TABLE examinations
            ADD COLUMN clotting INTEGER NOT NULL DEFAULT 0
        """)

    # Seed default users if empty
    user_count = cur.execute("SELECT COUNT(*) FROM users").fetchone()[0]
    if user_count == 0:
        users = [
            (
                "Siti Rahma",
                "owner@dairyconnect.id",
                generate_password_hash("owner123"),
                "owner",
                "Owner / Perawat",
                "0812-3456-7890",
                "Peternakan Dairy Connect Jember",
            ),
            (
                "Dias",
                "peternak@dairyconnect.id",
                generate_password_hash("pegawai123"),
                "pegawai",
                "Peternak (Pegawai)",
                "0813-9876-5432",
                "Peternakan Dairy Connect Jember",
            ),
        ]
        cur.executemany(
            """
            INSERT INTO users (name, email, password_hash, role, role_label, phone, farm_name)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            users,
        )

    # Seed cows if empty (matching PDF screenshots)
    cow_count = cur.execute("SELECT COUNT(*) FROM cows").fetchone()[0]
    if cow_count == 0:
        cows = [
            ("A001", "Bella", "FH - Fries Holland", "12 Januari 2022", "Dias", "Sehat", "21 Nov 2026", 24.5),
            ("A002", "Molly", "FH - Fries Holland", "05 Maret 2021", "Dias", "Mastitis", "21 Nov 2026", 15.2),
            ("A003", "Daisy", "Jersey", "18 Juli 2022", "Dias", "Sehat", "18 Nov 2026", 21.0),
            ("A004", "Rosa", "FH - Fries Holland", "22 September 2021", "Dias", "Mastitis", "20 Nov 2026", 17.8),
            ("A005", "Luna", "Simmental Perah", "03 Februari 2023", "Dias", "Sehat", "12 Nov 2026", 22.1),
            ("A006", "Stella", "FH - Fries Holland", "14 Agustus 2022", "Dias", "Sehat", "14 Nov 2026", 23.4),
            ("A008", "Nana", "Jersey", "29 November 2021", "Dias", "Mastitis", "17 Nov 2026", 18.6),
        ]
        cur.executemany(
            """
            INSERT INTO cows (cow_code, name, breed, birth_date, owner_name, current_status, last_checked, milk_yield_liters)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            cows,
        )

    # Seed examinations if empty (matching PDF screenshots)
    exam_count = cur.execute("SELECT COUNT(*) FROM examinations").fetchone()[0]
    if exam_count == 0:
        cow_rows = {r["cow_code"]: r["id"] for r in cur.execute("SELECT id, cow_code FROM cows").fetchall()}
        exams = [
            (
                cow_rows["A002"], "A002", "Molly", "Dias", "2026-11-21",
                json.dumps(["demam_tinggi", "produksi_susu_turun", "pembengkakan_ambing"]),
                "Pembengkakan ambing, demam tinggi, susu menurun",
                7.2, 39.8, 6.5, 820,
                "Ambing kuartir kanan terasa hangat dan keras saat diperah.",
                "Terdeteksi", 1, "Sakit (Mastitis)", 96.4, "Sakit (Mastitis)",
                "Antibiotik amoksilin 3x sehari, isolasi kandang, kompres ambing",
                json.dumps([
                    "Isolasi sapi ke kandang terpisah untuk mencegah penularan ke sapi lain.",
                    "Berikan antibiotik intramamari / sistemik (mis. amoksilin) sesuai dosis dokter hewan.",
                    "Lakukan kompres hangat pada ambing yang bengkak selama 15 menit, 2-3x sehari.",
                    "Perah susu secara terpisah dan buang susu dari kuartir ambing yang terinfeksi.",
                ]),
                "Selesai", "", "",
            ),
            (
                cow_rows["A001"], "A001", "Bella", "Dias", "2026-11-21",
                json.dumps(["demam_tinggi", "produksi_susu_turun"]),
                "Demam, susu menurun",
                6.9, 39.2, 5.7, 450,
                "Suhu tubuh sedikit meningkat sejak pagi hari.",
                "Terdeteksi", 1, "Sakit (Mastitis)", 84.2, "Sakit (Mastitis)",
                "Kompres hangat pada ambing, antibiotik topikal, uji CMT berkala",
                json.dumps([
                    "Lakukan kompres hangat pada kelenjar ambing dan jaga kebersihan area puting.",
                    "Oleskan salep antibiotik topikal sesuai anjuran tenaga kesehatan hewan.",
                    "Pantau pH, suhu, dan volume produksi susu setiap sesi pemerahan.",
                ]),
                "Selesai", "", "",
            ),
            (
                cow_rows["A004"], "A004", "Rosa", "Dias", "2026-11-20",
                json.dumps(["demam_tinggi", "lemas", "nafsu_makan_berkurang", "pembengkakan_ambing"]),
                "Demam tinggi, lemas, pembengkakan ambing",
                7.3, 40.1, 6.8, 910,
                "Sapi tampak lesu dan menolak konsentrat pagi.",
                "Terdeteksi", 1, "Sakit (Mastitis)", 97.8, "Sakit (Mastitis)",
                "Infus cairan, istirahat total, panggil dokter hewan",
                json.dumps([
                    "Berikan infus cairan elektrolit untuk mengatasi dehidrasi dan lemas.",
                    "Isolasi sapi dan istirahatkan di kandang bersih dengan alas kering.",
                    "Panggil dokter hewan untuk penanganan mastitis klinis akut.",
                ]),
                "Selesai", "", "Siti Rahma",
            ),
            (
                cow_rows["A008"], "A008", "Nana", "Dias", "2026-11-17",
                json.dumps(["pembengkakan_ambing", "produksi_susu_turun"]),
                "Pembengkakan ambing ringan",
                6.95, 39.0, 5.8, 520,
                "Terdeteksi pembengkakan ringan pada puting kiri depan.",
                "Terdeteksi", 1, "Sakit (Mastitis)", 88.5, "Sakit (Mastitis)",
                "Kompres hangat pada ambing, antibiotik topikal",
                json.dumps([
                    "Kompres hangat pada ambing 2x sehari.",
                    "Oleskan antibiotik topikal dan pantau penurunan bengkak.",
                ]),
                "Selesai", "", "",
            ),
            (
                cow_rows["A003"], "A003", "Daisy", "Dias", "2026-11-18",
                json.dumps(["nafsu_makan_berkurang"]),
                "Nafsu makan turun",
                6.65, 38.2, 4.5, 130,
                "Konsumsi hijauan berkurang sedikit.",
                "Selesai", 0, "Sehat", 92.1, "Sehat",
                "Pemberian pakan bernutrisi tinggi, vitamin B",
                json.dumps([
                    "Berikan pakan hijauan segar dan suplemen vitamin B kompleks.",
                    "Pantau nafsu makan dalam 24 jam.",
                ]),
                "Selesai", "", "Siti Rahma",
            ),
            (
                cow_rows["A006"], "A006", "Stella", "Dias", "2026-11-14",
                json.dumps([]),
                "Pemeriksaan rutin (tidak ada gejala)",
                6.64, 38.0, 4.4, 110,
                "Kondisi sangat baik, produksi stabil.",
                "Selesai", 0, "Sehat", 98.0, "Sehat",
                "Pemantauan rutin, tidak ada tindakan khusus",
                json.dumps([
                    "Pertahankan sanitasi kandang dan kebersihan pemerahan.",
                ]),
                "Selesai", "", "Siti Rahma",
            ),
        ]
        cur.executemany(
            """
            INSERT INTO examinations (
                cow_id, cow_code, cow_name, examined_by, exam_date,
                symptoms_json, symptoms_summary, ph_susu, suhu_susu,
                konduktivitas_listrik, sel_somatik, notes, exam_status,
                ai_prediction, ai_label, confidence_score, severity,
                recommendation_summary, recommendation_steps_json,
                ai_status, rejection_reason, verified_by
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            exams,
        )

    # Migrasi status data lama agar konsisten dengan alur deteksi (hanya Menunggu Deteksi -> Selesai)
    cur.execute("""
        UPDATE examinations
        SET ai_status = 'Menunggu Deteksi'
        WHERE ai_prediction = -1 AND ai_status != 'Menunggu Deteksi'
    """)
    cur.execute("""
        UPDATE examinations
        SET ai_status = 'Selesai',
            exam_status = CASE WHEN exam_status IN ('Terkirim', 'Diproses', 'Tersimpan') THEN 'Terdeteksi' ELSE exam_status END,
            rejection_reason = ''
        WHERE ai_prediction IN (0, 1) AND ai_status != 'Selesai'
    """)

    # Migrasi label hasil AI agar seragam dengan output model (Sehat / Sakit (Mastitis))
    cur.execute("""
        UPDATE examinations
        SET ai_label = 'Sehat'
        WHERE ai_prediction = 0 AND ai_label != 'Sehat'
    """)
    cur.execute("""
        UPDATE examinations
        SET ai_label = 'Sakit (Mastitis)'
        WHERE ai_prediction = 1 AND ai_label != 'Sakit (Mastitis)'
    """)
    cur.execute("""
        UPDATE examinations
        SET ai_label = 'Belum Dideteksi'
        WHERE ai_prediction = -1 AND ai_label != 'Belum Dideteksi'
    """)

    # Seragamkan kategori (severity) dan rekomendasi data lama dengan output _build_recommendations
    from ml_service.inference import _build_recommendations

    existing_exams = cur.execute(
        "SELECT id, ai_prediction, clotting, sel_somatik, ph_susu, severity, recommendation_summary FROM examinations WHERE ai_prediction IN (0, 1)"
    ).fetchall()
    for ex in existing_exams:
        rec = _build_recommendations(
            ex["ai_prediction"],
            {
                "Clotting": ex["clotting"] or 0,
                "Somatic_Cell_Count": ex["sel_somatik"] or 0,
                "Milk_pH": ex["ph_susu"] or 0,
            },
        )
        if ex["severity"] != rec["severity"] or ex["recommendation_summary"] != rec["summary"]:
            cur.execute(
                """
                UPDATE examinations
                SET severity = ?,
                    recommendation_summary = ?,
                    recommendation_steps_json = ?
                WHERE id = ?
                """,
                (rec["severity"], rec["summary"], json.dumps(rec["steps"]), ex["id"]),
            )

    conn.commit()
    conn.close()
