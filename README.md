# Dairy Connect

Sistem pendukung keputusan berbasis web untuk deteksi mastitis pada sapi perah menggunakan model **Random Forest**. Dibangun untuk peternak, perawat, dan pemilik peternakan di Indonesia.

---

## Fitur Utama

- **Deteksi Mastitis otomatis** berbasis AI (Random Forest) dari parameter susu dan gejala klinis
- **Alur kerja 3 role**: Peternak mengisi pemeriksaan → Perawat menjalankan deteksi AI → Owner memverifikasi rekomendasi
- **Dashboard per role** dengan statistik pemeriksaan dan notifikasi
- **Manajemen sapi** (tambah, edit, hapus) dengan riwayat pemeriksaan per sapi
- **Arsip pemeriksaan** untuk riwayat jangka panjang
- **Manajemen akun pengguna** oleh Owner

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
│   ├── mastitis_rf_model.joblib   # Model terlatih
│   └── model_metrics.json         # Metrik hasil training terakhir
│
├── static/
│   ├── css/styles.css      # Design system & stylesheet
│   ├── js/app.js           # Frontend SPA (vanilla JS)
│   └── img/               # Aset gambar dan ikon aplikasi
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

---

## Akun Demo

| Role     | Email                       | Password     |
|----------|-----------------------------|--------------|
| Owner    | owner@dairyconnect.id       | owner123     |
| Peternak | peternak@dairyconnect.id    | pegawai123   |
| Perawat  | perawat@dairyconnect.id     | perawat123   |

---

## Role & Hak Akses

### Owner
- Melihat dashboard ringkasan seluruh pemeriksaan
- Memverifikasi rekomendasi AI: **Setujui** atau **Tolak**
- Mengarsipkan pemeriksaan yang sudah selesai
- Mengelola data sapi (tambah, edit, hapus)
- Mengelola akun pengguna (tambah, edit, hapus)

### Peternak (Pegawai)
- Mengisi form pemeriksaan sapi: pilih sapi, input gejala dan parameter susu
- Melihat riwayat pemeriksaan sapi
- Menambah data sapi baru

### Perawat
- Menjalankan deteksi AI pada pemeriksaan yang masuk (status *Menunggu*)
- Melihat hasil deteksi dan rekomendasi perawatan
- Filter pemeriksaan berdasarkan status: Semua, Menunggu, Disetujui, Ditolak, Selesai

---

## Alur Pemeriksaan

```
Peternak → isi form pemeriksaan (gejala + parameter susu)
    ↓
Backend simpan ke DB, status: "Menunggu"
    ↓
Perawat → klik Deteksi pada pemeriksaan yang menunggu
    ↓
Model Random Forest → klasifikasi Mastitis / Non-Mastitis
    ↓
Sistem generate rekomendasi perawatan
    ↓
Owner → Setujui atau Tolak rekomendasi
    ↓
Status akhir: "Selesai" atau "Ditolak"
```

---

## REST API

| Method | Endpoint                                  | Deskripsi                              | Role           |
|--------|-------------------------------------------|----------------------------------------|----------------|
| POST   | `/api/login`                              | Login, buat session                    | Semua          |
| POST   | `/api/logout`                             | Logout, hapus session                  | Semua          |
| GET    | `/api/me`                                 | Data user yang sedang login            | Semua          |
| GET    | `/api/dashboard`                          | Statistik dashboard                    | Semua          |
| GET    | `/api/cows`                               | Daftar sapi                            | Semua          |
| POST   | `/api/cows`                               | Tambah sapi baru                       | Owner, Peternak|
| PUT    | `/api/cows/<id>`                          | Edit data sapi                         | Owner, Peternak|
| DELETE | `/api/cows/<id>`                          | Hapus sapi                             | Owner          |
| GET    | `/api/examinations`                       | Daftar pemeriksaan                     | Semua          |
| POST   | `/api/examinations`                       | Buat pemeriksaan baru                  | Peternak       |
| POST   | `/api/examinations/<id>/detect`           | Jalankan deteksi AI                    | Perawat        |
| PATCH  | `/api/examinations/<id>/status`           | Update status (Setujui/Tolak)          | Owner          |
| GET    | `/api/examinations/archived`              | Daftar arsip pemeriksaan               | Owner          |
| PATCH  | `/api/examinations/<id>/archive`          | Arsipkan pemeriksaan                   | Owner          |
| PATCH  | `/api/examinations/<id>/restore`          | Pulihkan dari arsip                    | Owner          |
| GET    | `/api/users`                              | Daftar pengguna                        | Owner          |
| POST   | `/api/users`                              | Tambah pengguna baru                   | Owner          |
| PUT    | `/api/users/<id>`                         | Edit data pengguna                     | Owner          |

---

## Dataset & Model

- **Dataset**: [Cow Mastitis from Milk — Kaggle](https://www.kaggle.com/datasets/amithadityacp/cow-mastitisfrom-milk)
- **Fitur model**: `Day`, `Milk_Temperature`, `Milk_pH`, `Milk_Conductivity`, `Somatic_Cell_Count`, `Milk_Yield`, `Clotting`
- **Target**: `class1` (0 = Non-Mastitis, 1 = Mastitis)
- **Algoritma**: Random Forest (150 estimators, max_depth=10, class_weight=balanced)
- **SCC normal**: < 200.000 sel/mL (input form dalam satuan ×10³)

---

## Arsitektur

```
Browser (index.html + app.js)
    │
    │  HTTP REST (fetch /api/*)
    ▼
app.py  ←── database.py (SQLite)
    │
    │  predict_mastitis()  ← khusus dipanggil saat Perawat klik Deteksi
    ▼
ml_service/inference.py
    │
    │  load .joblib
    ▼
models/mastitis_rf_model.joblib
```
