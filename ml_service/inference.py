"""
AI Inference Service Layer (Section 3.1.3).
Loads the serialized Random Forest model (.joblib) trained on Kaggle dataset
(amithadityacp/cow-mastitisfrom-milk) and runs mastitis prediction + recommendation mapping.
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
            from ml_service.train_model import train_and_export
            train_and_export()
        _MODEL_BUNDLE = joblib.load(MODEL_PATH)
    return _MODEL_BUNDLE


def get_model_metrics() -> dict:
    bundle = get_model_bundle()
    return bundle.get("metrics", {})


def _build_recommendations(pred_class: int, confidence: float, symptoms: dict, milk_row: dict) -> dict:
    """Match AI classification result with relevant treatment recommendations (Section 3.1.2)."""
    swelling = symptoms.get("pembengkakan_ambing", 0) == 1
    fever = symptoms.get("demam_tinggi", 0) == 1
    milk_drop = symptoms.get("produksi_susu_turun", 0) == 1
    weakness = symptoms.get("lemas", 0) == 1
    respiratory = symptoms.get("pernapasan_tidak_normal", 0) == 1 or symptoms.get("batuk", 0) == 1
    diarrhea = symptoms.get("diare", 0) == 1
    wound = symptoms.get("luka_fisik", 0) == 1
    clotting = milk_row.get("Clotting", 0) == 1

    if pred_class == 1:
        if (fever and swelling and milk_drop) or clotting or confidence >= 85:
            severity = "Mastitis Klinis (Tinggi)"
            summary = "Antibiotik amoksilin 3x sehari, isolasi kandang, kompres ambing"
            steps = [
                "Isolasi sapi ke kandang terpisah untuk mencegah penularan ke sapi lain.",
                "Berikan antibiotik intramamari / sistemik (mis. amoksilin) sesuai dosis dokter hewan.",
                "Lakukan kompres hangat pada ambing yang bengkak selama 15 menit, 2-3x sehari.",
                "Perah susu secara terpisah dan buang susu dari kuartir ambing yang terinfeksi / menggumpal.",
                "Segera hubungi dokter hewan untuk pemeriksaan lanjutan dan konfirmasi medis.",
            ]
        else:
            severity = "Indikasi Mastitis Subklinis (Sedang)"
            summary = "Kompres hangat pada ambing, antibiotik topikal, uji CMT berkala"
            steps = [
                "Lakukan kompres hangat pada kelenjar ambing dan jaga kebersihan area puting (teat dipping).",
                "Oleskan salep antibiotik topikal pada ambing sesuai anjuran tenaga kesehatan hewan.",
                "Pantau pH, suhu, konduktivitas listrik, dan volume produksi susu setiap sesi pemerahan.",
                "Lakukan uji California Mastitis Test (CMT) ulang dalam 24-48 jam.",
            ]
    else:
        symptom_count = sum(int(v) for v in symptoms.values())
        if symptom_count >= 2 or weakness or diarrhea or respiratory or wound:
            severity = "Non-Mastitis (Perlu Pemantauan)"
            summary = "Suplemen vitamin B kompleks, pakan bernutrisi, pantau suhu tubuh"
            steps = [
                "Parameter susu tidak menunjukkan indikasi mastitis, namun sapi memiliki gejala fisik lain.",
                "Berikan pakan bernutrisi tinggi, air minum bersih ad libitum, dan suplemen vitamin.",
                "Pantau kondisi fisik dan nafsu makan selama 24 jam ke depan.",
                "Jika gejala (seperti demam, diare, atau sesak napas) berlanjut, konsultasikan ke dokter hewan.",
            ]
        else:
            severity = "Sehat / Normal"
            summary = "Pemantauan rutin, jaga sanitasi kandang dan kebersihan pemerahan"
            steps = [
                "Kondisi sapi dan parameter susu terpantau normal tanpa indikasi mastitis.",
                "Pertahankan kebersihan kandang, alat perah, dan prosedur teat dipping pasca-perah.",
                "Lanjutkan pencatatan produksi susu harian secara berkala.",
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
        "label": "Indikasi Mastitis" if pred_class == 1 else "Normal / Non-Mastitis",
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
