import os
import json
import joblib
import pandas as pd
from sklearn.model_selection import train_test_split
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import accuracy_score, classification_report, confusion_matrix

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATASET_PATH = os.path.join(BASE_DIR, "training", "cow_milk_mastitis_dataset.csv")
MODELS_DIR = os.path.join(BASE_DIR, "models")
MODEL_OUTPUT_PATH = os.path.join(MODELS_DIR, "mastitis_rf_model.joblib")
METRICS_OUTPUT_PATH = os.path.join(MODELS_DIR, "model_metrics.json")

LABEL_NAMES = {
    0: "Sehat",
    1: "Sakit (Mastitis)"
}


def train_and_export():
    os.makedirs(MODELS_DIR, exist_ok=True)

    if not os.path.exists(DATASET_PATH):
        raise FileNotFoundError(f"Dataset tidak ditemukan di: {DATASET_PATH}")

    df = pd.read_csv(DATASET_PATH)
    df = df.dropna().drop_duplicates()
    df.columns = df.columns.str.strip()

    # Hapus kolom identitas dan 'day' agar fokus pada 6 parameter kualitas susu
    cols_to_drop = [col for col in df.columns if col.lower() in ['cow_id', 'id', 'no', 'index', 'day']]
    if cols_to_drop:
        df = df.drop(columns=cols_to_drop)

    target_col = 'class1' if 'class1' in df.columns else df.columns[-1]

    X = df.drop(columns=[target_col]).copy()
    y = df[target_col].astype(int)

    X_train, X_test, y_train, y_test = train_test_split(
        X, y,
        test_size=0.20,
        random_state=42,
        stratify=y
    )

    rf_model = RandomForestClassifier(
        n_estimators=100,
        max_depth=8,
        min_samples_leaf=5,
        min_samples_split=10,
        random_state=42,
        class_weight="balanced"
    )

    rf_model.fit(X_train, y_train)

    y_pred = rf_model.predict(X_test)
    accuracy = accuracy_score(y_test, y_pred)

    print(f"Fitur yang digunakan ({len(X.columns)}): {list(X.columns)}")
    print(f"Akurasi Model Keseluruhan: {accuracy * 100:.2f}%")
    print("\nClassification Report:")
    print(classification_report(y_test, y_pred, target_names=[LABEL_NAMES[0], LABEL_NAMES[1]]))

    metrics_data = {
        "accuracy": round(float(accuracy) * 100, 2),
        "total_samples": int(len(df)),
        "train_samples": int(len(X_train)),
        "test_samples": int(len(X_test)),
        "feature_columns": list(X.columns),
        "confusion_matrix": confusion_matrix(y_test, y_pred).tolist()
    }

    model_bundle = {
        "model": rf_model,
        "feature_columns": list(X.columns),
        "labels": LABEL_NAMES,
        "metrics": metrics_data
    }

    joblib.dump(model_bundle, MODEL_OUTPUT_PATH)
    with open(METRICS_OUTPUT_PATH, "w") as f:
        json.dump(metrics_data, f, indent=4)

    print(f"[SUKSES] Model disimpan ke: {MODEL_OUTPUT_PATH}")
    return model_bundle


if __name__ == "__main__":
    train_and_export()