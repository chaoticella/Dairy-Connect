"""
Offline Random Forest model training for Dairy Connect using the Kaggle dataset:
amithadityacp/cow-mastitisfrom-milk

Implements Section 3.2:
1. Data Preparation (Pandas, cleaning, numeric validation, 80/20 stratified split)
2. Model Training (Scikit-Learn RandomForestClassifier + Accuracy, Precision, Recall, F1-Score)
3. Model Serialization (.joblib export)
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


def load_kaggle_dataset(local_backup_path: str) -> pd.DataFrame:
    """Download Kaggle dataset via kagglehub (with local CSV backup fallback)."""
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


def train_and_export():
    base_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    dataset_path = os.path.join(base_dir, "ml_service", "cow_milk_mastitis_dataset.csv")
    model_dir = os.path.join(base_dir, "models")
    os.makedirs(model_dir, exist_ok=True)
    model_path = os.path.join(model_dir, "mastitis_rf_model.joblib")
    metrics_path = os.path.join(model_dir, "model_metrics.json")

    # 1. Data Preparation
    df = load_kaggle_dataset(dataset_path)
    df = df.dropna().drop_duplicates().reset_index(drop=True)

    for col in FEATURE_COLUMNS + [TARGET_COLUMN]:
        df[col] = pd.to_numeric(df[col], errors="coerce")
    df = df.dropna(subset=FEATURE_COLUMNS + [TARGET_COLUMN]).reset_index(drop=True)

    X = df[FEATURE_COLUMNS]
    y = df[TARGET_COLUMN].astype(int)

    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.20, random_state=42, stratify=y
    )

    # 2. Model Training
    rf_model = RandomForestClassifier(
        n_estimators=150,
        max_depth=10,
        min_samples_split=4,
        class_weight="balanced",
        random_state=42,
        n_jobs=-1,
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
        "n_estimators": 150,
        "train_samples": int(len(X_train)),
        "test_samples": int(len(X_test)),
    }

    # 3. Model Serialization
    bundle = {
        "model": rf_model,
        "feature_columns": FEATURE_COLUMNS,
        "metrics": metrics,
    }
    joblib.dump(bundle, model_path)
    with open(metrics_path, "w", encoding="utf-8") as f:
        json.dump(metrics, f, indent=2)

    print("Kaggle Random Forest model trained and exported successfully!")
    print(f"Model saved to: {model_path}")
    print(f"Metrics: {json.dumps(metrics, indent=2)}")
    return metrics


if __name__ == "__main__":
    train_and_export()
