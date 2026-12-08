"""
Offline Random Forest model training for Dairy Connect using the Kaggle dataset:
amithadityacp/cow-mastitisfrom-milk

Jalankan dari root project:
    python training/train_model.py

Proses:
1. Data Preparation  — Pandas, cleaning, numeric validation, 80/20 stratified split
2. Model Training    — Scikit-Learn RandomForestClassifier + Accuracy, Precision, Recall, F1
3. Model Serialization — ekspor ke models/mastitis_rf_model.joblib
"""

import glob
import json
import os
import joblib
import kagglehub
import pandas as pd
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import accuracy_score, f1_score, precision_score, recall_score
from sklearn.model_selection import train_test_split

FEATURE_COLUMNS = [
    "Day",
    "Milk_Temperature",
    "Milk_pH",
    "Milk_Conductivity",
    "Somatic_Cell_Count",
    "Milk_Yield",
    "Clotting",
]
TARGET_COLUMN = "class1"

# Lokasi file relatif terhadap root project (bukan folder training/)
_THIS_DIR = os.path.dirname(os.path.abspath(__file__))
BASE_DIR = os.path.dirname(_THIS_DIR)                           # root project
DATASET_PATH = os.path.join(_THIS_DIR, "cow_milk_mastitis_dataset.csv")
MODEL_DIR = os.path.join(BASE_DIR, "models")
MODEL_PATH = os.path.join(MODEL_DIR, "mastitis_rf_model.joblib")
METRICS_PATH = os.path.join(MODEL_DIR, "model_metrics.json")


def load_kaggle_dataset(local_backup_path: str) -> pd.DataFrame:
    """Download dataset via kagglehub; fallback ke CSV lokal jika gagal."""
    try:
        path = kagglehub.dataset_download("amithadityacp/cow-mastitisfrom-milk")
        csv_files = glob.glob(os.path.join(path, "*.csv"))
        if csv_files:
            df = pd.read_csv(csv_files[0])
            df.to_csv(local_backup_path, index=False)
            return df
    except Exception as exc:
        print(f"Peringatan: gagal mengunduh dari kagglehub ({exc}), mencoba cadangan lokal...")

    if os.path.exists(local_backup_path):
        return pd.read_csv(local_backup_path)
    raise FileNotFoundError("Dataset Kaggle tidak ditemukan dan cadangan lokal tidak tersedia.")


def train_and_export() -> dict:
    """Latih model dan ekspor ke models/."""
    os.makedirs(MODEL_DIR, exist_ok=True)

    # 1. Data Preparation
    df = load_kaggle_dataset(DATASET_PATH)
    df = df.dropna().drop_duplicates().reset_index(drop=True)
    df.columns = df.columns.str.strip()

    cols_to_drop = [col for col in df.columns if col.lower() in ["cow_id", "id", "no", "index"]]
    if cols_to_drop:
        df = df.drop(columns=cols_to_drop)

    for col in FEATURE_COLUMNS + [TARGET_COLUMN]:
        df[col] = pd.to_numeric(df[col], errors="coerce")
    df = df.dropna(subset=FEATURE_COLUMNS + [TARGET_COLUMN]).reset_index(drop=True)

    X = df[FEATURE_COLUMNS].copy()
    y = df[TARGET_COLUMN].astype(int)

    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.20, random_state=42, stratify=y
    )

    # 2. Model Training
    rf_model = RandomForestClassifier(
        n_estimators=100,
        max_depth=8,
        random_state=42,
        class_weight="balanced",
    )
    rf_model.fit(X_train, y_train)

    y_pred = rf_model.predict(X_test)
    metrics = {
        "dataset": "kaggle: amithadityacp/cow-mastitisfrom-milk",
        "total_samples": int(len(df)),
        "accuracy": round(float(accuracy_score(y_test, y_pred)) * 100, 2),
        "precision": round(float(precision_score(y_test, y_pred)) * 100, 2),
        "recall": round(float(recall_score(y_test, y_pred)) * 100, 2),
        "f1_score": round(float(f1_score(y_test, y_pred)) * 100, 2),
        "n_estimators": 100,
        "max_depth": 8,
        "train_samples": int(len(X_train)),
        "test_samples": int(len(X_test)),
    }

    # 3. Model Serialization
    bundle = {
        "model": rf_model,
        "feature_columns": FEATURE_COLUMNS,
        "metrics": metrics,
    }
    joblib.dump(bundle, MODEL_PATH)
    with open(METRICS_PATH, "w", encoding="utf-8") as f:
        json.dump(metrics, f, indent=2)

    print("Model berhasil dilatih dan diekspor!")
    print(f"Model  : {MODEL_PATH}")
    print(f"Metrics: {json.dumps(metrics, indent=2)}")
    return metrics


if __name__ == "__main__":
    train_and_export()
