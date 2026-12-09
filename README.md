# Dairy Connect

Sistem pendukung keputusan berbasis web untuk deteksi mastitis pada sapi perah menggunakan model **Random Forest**. Dibangun untuk peternak, perawat, dan pemilik peternakan sapi perah.

---

## Struktur Project

```text
Dairy-Connect/
│
├── app.py                              # Backend Flask — routing, auth, REST API
├── database.py                         # Data layer — SQLite schema, migrasi, seed data
├── requirements.txt                    # Dependensi Python
│
├── ml_service/                         # Runtime AI (inference only)
│   ├── __init__.py
│   └── inference.py                    # Muat model .joblib, prediksi mastitis, rekomendasi
│
├── training/                           # Offline training
│   ├── __init__.py
│   ├── train_model.py                  # Skrip training Random Forest
│   └── cow_milk_mastitis_dataset.csv   # Dataset Kaggle (800 baris)
│
├── models/                             # Artifact model (di-generate oleh training/)
│   ├── mastitis_rf_model.joblib        # Model terlatih (Random Forest bundle)
│   └── model_metrics.json              # Metrik hasil training terakhir
│
└── static/
    ├── index.html                      # HTML shell untuk SPA
    ├── css/styles.css                  # Design system & stylesheet
    ├── js/app.js                       # Frontend SPA (vanilla JS)
    └── img/                            # Aset gambar & ikon UI
```

---

## Cara Menjalankan

### 1. Install dependensi

```bash
pip install -r requirements.txt
```

### 2. (Opsional) Latih ulang model

Jika file `models/mastitis_rf_model.joblib` belum ada atau ingin memperbarui model dari `training/cow_milk_mastitis_dataset.csv`:

```bash
python training/train_model.py
```

### 3. Jalankan server

```bash
python app.py
```

Buka browser di `http://127.0.0.1:5000`

### Akun Demo

| Role     | Email                      | Password    |
|----------|----------------------------|-------------|
| Owner    | owner@dairyconnect.id      | owner123    |
| Peternak | peternak@dairyconnect.id   | pegawai123  |
| Perawat  | perawat@dairyconnect.id    | perawat123  |

Atau gunakan kartu **Akun Demo** di halaman login untuk mengisi email & kata sandi otomatis.

---

## Arsitektur

```text
Browser (static/index.html + static/js/app.js)
    │
    │  HTTP REST (fetch /api/*)
    ▼
app.py  ←── database.py (SQLite: dairy_connect.db)
    │
    │  predict_mastitis()
    ▼
ml_service/inference.py
    │
    │  load .joblib
    ▼
models/mastitis_rf_model.joblib
```

### Alur Pemeriksaan & Deteksi Mastitis

1. **Peternak (`pegawai`)** memilih sapi dan mengisi parameter kualitas susu pada menu **Pemeriksaan** (status awal: `Menunggu Deteksi`).
2. **Perawat (`perawat`)** menjalankan tombol **Deteksi** pada pemeriksaan yang menunggu, sehingga backend memanggil model Random Forest di `ml_service/inference.py`.
3. **Model Random Forest** mengklasifikasikan kondisi sapi menjadi **Sehat** (`0`) atau **Sakit (Mastitis)** (`1`) beserta rekomendasi tindakan perawatan.
4. **Owner (`owner`)** dapat memantau dashboard, melihat hasil deteksi, mengarsipkan/memulihkan data pemeriksaan, serta mengelola data sapi dan akun pengguna.

---

## Dataset & Model

- **Dataset**: [Cow Mastitis from Milk — Kaggle](https://www.kaggle.com/datasets/amithadityacp/cow-mastitisfrom-milk) (`training/cow_milk_mastitis_dataset.csv`, 800 sampel: 640 train / 160 test)
- **Fitur model** (6 fitur tanpa `Cow_ID` & `Day`): `Milk_Temperature`, `Milk_pH`, `Milk_Conductivity`, `Somatic_Cell_Count`, `Milk_Yield`, `Clotting`
- **Target**: `class1` (`0` = Sehat, `1` = Sakit (Mastitis))
- **Algoritma**: Random Forest (`n_estimators=100`, `max_depth=8`, `min_samples_leaf=5`, `min_samples_split=10`, `class_weight="balanced"`, akurasi uji `95.0%`)
