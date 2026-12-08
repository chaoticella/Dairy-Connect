# Dairy Connect

Sistem pendukung keputusan berbasis web untuk deteksi mastitis pada sapi perah menggunakan model **Random Forest**. Dibangun untuk peternak dan perawat sapi di Indonesia.

---

## Struktur Project

```
Dairy-Connect/
│
├── app.py                  # Backend Flask — routing, auth, REST API
├── database.py             # Data layer — SQLite schema, seed data, koneksi DB
├── requirements.txt        # Dependensi Python
│
├── ml_service/             # Runtime AI (inference only)
│   ├── __init__.py
│   └── inference.py        # Muat model .joblib, prediksi mastitis, rekomendasi
│
├── training/               # Offline training (jalankan sekali untuk buat model)
│   ├── __init__.py
│   ├── train_model.py      # Skrip training Random Forest
│   └── cow_milk_mastitis_dataset.csv  # Backup dataset Kaggle
│
├── models/                 # Artifact model (di-generate oleh training/)
│   ├── mastitis_rf_model.joblib   # Model terlatih (di-generate, tidak di-commit)
│   └── model_metrics.json         # Metrik hasil training terakhir
│
├── static/
│   ├── css/styles.css      # Design system & stylesheet
│   ├── js/app.js           # Frontend SPA (vanilla JS)
│   └── img/cow-avatar.svg
│
└── templates/
    └── index.html          # HTML shell untuk SPA
```

---

## Cara Menjalankan

### 1. Install dependensi

```bash
pip install -r requirements.txt
```

### 2. (Opsional) Latih ulang model

Jika file `models/mastitis_rf_model.joblib` belum ada atau ingin memperbarui model:

```bash
python training/train_model.py
```

> Script ini akan mengunduh dataset dari Kaggle via `kagglehub` secara otomatis.
> Pastikan sudah login Kaggle (`kaggle.json` tersedia) atau gunakan backup CSV lokal di `training/`.

### 3. Jalankan server

```bash
python app.py
```

Buka browser di `http://localhost:5000`

### Akun Demo

| Role   | Email                      | Password    |
|--------|----------------------------|-------------|
| Owner  | owner@dairyconnect.id      | owner123    |
| Pegawai| peternak@dairyconnect.id   | pegawai123  |

Atau gunakan tombol **Quick Login** di halaman login.

---

## Arsitektur

```
Browser (index.html + app.js)
    │
    │  HTTP REST (fetch /api/*)
    ▼
app.py  ←── database.py (SQLite)
    │
    │  predict_mastitis()
    ▼
ml_service/inference.py
    │
    │  load .joblib
    ▼
models/mastitis_rf_model.joblib
```

### Alur pemeriksaan sapi (Pegawai → AI → Owner)

1. **Pegawai** mengisi form pemeriksaan (gejala + data sapi)
2. **Backend** mengkonversi gejala ke parameter susu, lalu memanggil model RF
3. **Model RF** mengklasifikasikan: *Mastitis* atau *Normal*
4. **Sistem** menghasilkan rekomendasi perawatan berdasarkan hasil klasifikasi
5. **Owner** memverifikasi rekomendasi (Setujui / Tolak) di dashboard

---

## Dataset & Model

- **Dataset**: [Cow Mastitis from Milk — Kaggle](https://www.kaggle.com/datasets/amithadityacp/cow-mastitisfrom-milk)
- **Fitur model**: `Day`, `Milk_Temperature`, `Milk_pH`, `Milk_Conductivity`, `Somatic_Cell_Count`, `Milk_Yield`, `Clotting`
- **Target**: `class1` (0 = Non-Mastitis, 1 = Mastitis)
- **Algoritma**: Random Forest (150 estimators, max_depth=10, class_weight=balanced)
