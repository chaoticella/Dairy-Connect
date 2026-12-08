"""
AI Inference Service Layer.
Memuat model Random Forest (.joblib) yang dilatih dari dataset Kaggle
(amithadityacp/cow-mastitisfrom-milk) dan menjalankan prediksi mastitis
beserta pemetaan rekomendasi perawatan.

Jika model belum ada, otomatis menjalankan training/train_model.py sebagai fallback.
"""

import os
import joblib
import pandas as pd

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MODEL_PATH = os.path.join(BASE_DIR, "models", "mastitis_rf_model.joblib")

_MODEL_BUNDLE = None


def get_model_bundle():
    global _MODEL_BUNDLE
    if _MODEL_BUNDLE is None:
        if not os.path.exists(MODEL_PATH):
            # Fallback: jalankan training jika model belum ada
            import sys
            sys.path.insert(0, BASE_DIR)
            from training.train_model import train_and_export
            train_and_export()
        _MODEL_BUNDLE = joblib.load(MODEL_PATH)
    return _MODEL_BUNDLE


def get_model_metrics() -> dict:
    bundle = get_model_bundle()
    return bundle.get("metrics", {})


LABEL_NAMES = {
    0: "Sehat",
    1: "Sakit (Mastitis)",
}


def _build_recommendations(pred_class: int, confidence: float, symptoms: dict, milk_row: dict) -> dict:
    """Memberikan rekomendasi SOP peternakan & tindakan medis berdasarkan hasil klasifikasi dan parameter susu."""
    clotting = milk_row.get("Clotting", 0) == 1
    scc = milk_row.get("Somatic_Cell_Count", 0)
    milk_ph = milk_row.get("Milk_pH", 0)

    if pred_class == 1:
        severity = "Mastitis Klinis (Tinggi)" if (clotting or scc > 400 or confidence >= 85) else "Sakit (Mastitis)"
        summary = "Isolasi sapi, perah paling terakhir, stripping 3-4x/hari, post-milking teat dipping iodine, dan konsultasi dokter hewan."
        steps = [
            "Pisahkan sapi dari kelompok sehat untuk mencegah penularan silang.",
            "Perah sapi ini paling terakhir setelah semua sapi sehat selesai diperah.",
            "Susu dari ambing yang terinfeksi TIDAK BOLEH dicampur ke tangki penampungan atau dikonsumsi.",
            "Lakukan stripping (pengurasan susu tuntas secara manual) 3-4 kali sehari.",
            "Kompres ambing dengan air hangat jika terdapat pembengkakan/pengerasan pada kuartir.",
            "Konsultasikan dengan dokter hewan untuk pemberian antibiotik intramamari atau obat antiinflamasi.",
        ]
        if clotting:
            steps.append("[Spesifik] Ditemukan gumpalan (clotting) pada susu, menandakan mastitis telah mencapai tingkat klinis.")
        if scc > 400:
            steps.append(f"[Spesifik] Nilai SCC sangat tinggi ({scc}), respons kekebalan leukosit sedang aktif melawan patogen.")
        if milk_ph > 6.8:
            steps.append(f"[Spesifik] pH susu cenderung basa ({milk_ph}), menandakan permeabilitas kapiler ambing terganggu.")
        steps.extend([
            "Lakukan post-milking teat dipping dengan cairan antiseptik (iodine 0.5% - 1%) setelah pemerahan.",
            "Sterilkan mesin perah atau tangan pemerah dengan disinfektan sebelum memerah sapi lain.",
        ])
    else:
        severity = "Sehat"
        summary = "Pertahankan pre/post-dipping, jaga kebersihan alas kandang, dan lakukan uji CMT/SCC berkala."
        steps = [
            "Pertahankan prosedur pre-dipping dan post-dipping puting setiap sesi pemerahan.",
            "Jaga kebersihan dan kekeringan alas kandang (bedding) untuk meminimalkan kontaminasi bakteri lingkungan.",
            "Rutin lakukan uji California Mastitis Test (CMT) atau monitor Somatic Cell Count (SCC) bulanan.",
            "Kalibrasi mesin perah secara berkala agar tekanan vakum tidak merusak jaringan puting.",
        ]

    return {
        "severity": severity,
        "summary": summary,
        "steps": steps,
    }


def predict_mastitis(payload: dict) -> dict:
    """Run Random Forest inference using Kaggle model features."""
    bundle = get_model_bundle()
    model = bundle["model"]
    feature_columns = bundle["feature_columns"]

    milk_row = {
        "Day": int(payload.get("Day", 15)),
        "Milk_Temperature": float(payload.get("Milk_Temperature", 35.5)),
        "Milk_pH": float(payload.get("Milk_pH", 6.65)),
        "Milk_Conductivity": float(payload.get("Milk_Conductivity", 4.69)),
        "Somatic_Cell_Count": int(float(payload.get("Somatic_Cell_Count", 148))),
        "Milk_Yield": float(payload.get("Milk_Yield", 20.0)),
        "Clotting": int(bool(payload.get("Clotting", 0))),
    }

    symptom_keys = [
        "demam_tinggi",
        "produksi_susu_turun",
        "nafsu_makan_berkurang",
        "pembengkakan_ambing",
        "lemas",
        "diare",
        "mata_berair",
        "batuk",
        "luka_fisik",
        "pernapasan_tidak_normal",
    ]
    symptoms = {k: int(bool(payload.get(k, 0))) for k in symptom_keys}

    X_input = pd.DataFrame([milk_row], columns=feature_columns)
    pred_class = int(model.predict(X_input)[0])
    proba = model.predict_proba(X_input)[0]
    mastitis_prob = float(proba[1]) * 100.0
    confidence_score = round(float(proba[pred_class]) * 100.0, 1)

    rec = _build_recommendations(pred_class, mastitis_prob, symptoms, milk_row)

    return {
        "prediction": pred_class,
        "label": LABEL_NAMES.get(pred_class, "Sehat"),
        "confidence_score": confidence_score,
        "mastitis_probability": round(mastitis_prob, 1),
        "severity": rec["severity"],
        "recommendation_summary": rec["summary"],
        "recommendation_steps": rec["steps"],
        "disclaimer": (
            "Hasil klasifikasi dan rekomendasi ini berfungsi sebagai pendukung pengambilan "
            "keputusan peternak/perawat, bukan sebagai pengganti diagnosis maupun penanganan "
            "langsung oleh dokter hewan."
        ),
    }
