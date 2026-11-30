/**
 * Dairy Connect — Frontend Application (Presentation Layer)
 */

const state = {
  user: null,
  currentView: "dashboard",
  cows: [],
  examinations: [],
  users: [],
  dashboard: null,
  searchQuery: "",
  aiFilterStatus: "",
  preselectedCowId: null,
};

const SYMPTOMS = [
  { key: "demam_tinggi", label: "Demam tinggi (suhu > 39.5°C)" },
  { key: "produksi_susu_turun", label: "Produksi susu menurun drastis" },
  { key: "nafsu_makan_berkurang", label: "Nafsu makan berkurang" },
  { key: "pembengkakan_ambing", label: "Pembengkakan pada ambing" },
  { key: "lemas", label: "Lemas / lesu tidak beraktivitas" },
  { key: "diare", label: "Diare atau feses encer" },
  { key: "mata_berair", label: "Mata berair / kemerahan" },
  { key: "batuk", label: "Batuk berulang" },
  { key: "luka_fisik", label: "Luka fisik pada tubuh" },
  { key: "pernapasan_tidak_normal", label: "Pernapasan tidak normal" },
];

// ==================== HELPERS ====================
async function api(url, options = {}) {
  const res = await fetch(url, {
    credentials: "include",
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || "Terjadi kesalahan pada server.");
  }
  return data;
}

function showToast(message) {
  const toast = document.getElementById("toast");
  toast.textContent = message;
  toast.classList.remove("hidden");
  clearTimeout(window._toastTimer);
  window._toastTimer = setTimeout(() => toast.classList.add("hidden"), 3200);
}

function badgeClass(status) {
  const s = (status || "").toLowerCase();
  if (s.includes("terkirim") || s.includes("menunggu")) return "badge-menunggu";
  if (s.includes("diproses") || s.includes("disetujui") || s.includes("perawatan")) return "badge-disetujui";
  if (s.includes("selesai") || s.includes("sehat")) return "badge-selesai";
  if (s.includes("ditolak") || s.includes("perlu")) return "badge-ditolak";
  return "badge-disetujui";
}

function formatDateID(dateStr) {
  if (!dateStr || dateStr === "-") return "-";
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" });
}

function openModal(title, bodyHtml, footerHtml = "") {
  document.getElementById("modal-title").textContent = title;
  document.getElementById("modal-body").innerHTML = bodyHtml;
  document.getElementById("modal-footer").innerHTML = footerHtml;
  document.getElementById("modal-overlay").classList.remove("hidden");
}

function closeModal() {
  document.getElementById("modal-overlay").classList.add("hidden");
}

// ==================== AUTH & INIT ====================
async function initApp() {
  try {
    const health = await api("/api/health");
    if (health.metrics && health.metrics.accuracy) {
      const el = document.getElementById("login-accuracy");
      if (el) el.textContent = `${health.metrics.accuracy}%`;
    }
  } catch (_) {}

  try {
    const me = await api("/api/me");
    if (me.user) {
      state.user = me.user;
      enterApp();
    } else {
      showLogin();
    }
  } catch (_) {
    showLogin();
  }
}

function showLogin() {
  document.getElementById("login-view").classList.remove("hidden");
  document.getElementById("app-shell").classList.add("hidden");
}

async function enterApp() {
  document.getElementById("login-view").classList.add("hidden");
  document.getElementById("app-shell").classList.remove("hidden");

  const initials = state.user.name
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
  document.getElementById("sidebar-avatar").textContent = initials;
  document.getElementById("sidebar-user-name").textContent = state.user.name;
  document.getElementById("sidebar-user-role").textContent = state.user.role_label;

  buildSidebarNav();
  await refreshAllData();
  navigateTo("dashboard");
}

async function refreshAllData() {
  const [dashData, cowsData, examsData] = await Promise.all([
    api("/api/dashboard"),
    api("/api/cows"),
    api("/api/examinations"),
  ]);
  state.dashboard = dashData;
  state.cows = cowsData.cows || [];
  state.examinations = examsData.examinations || [];

  if (state.user.role === "owner") {
    const usersData = await api("/api/users");
    state.users = usersData.users || [];
  }
}

function buildSidebarNav() {
  const nav = document.getElementById("sidebar-nav");
  const isOwner = state.user.role === "owner";

  const items = isOwner
    ? [
        { id: "dashboard", icon: "🏠", label: "Dashboard" },
        { id: "rekomendasi", icon: "🤖", label: "Rekomendasi AI" },
        { id: "perawatan", icon: "🩺", label: "Perawatan Sapi" },
        { id: "pemeriksaan", icon: "📝", label: "Pemeriksaan Sapi" },
        { id: "sapi", icon: "🐄", label: "Data Sapi" },
        { id: "akun", icon: "👥", label: "Data Akun" },
        { id: "profil", icon: "👤", label: "Profil Saya" },
      ]
    : [
        { id: "dashboard", icon: "🏠", label: "Dashboard" },
        { id: "sapi", icon: "🐄", label: "Data Sapi" },
        { id: "pemeriksaan", icon: "📝", label: "Pemeriksaan Sapi" },
        { id: "riwayat", icon: "📋", label: "Riwayat Pemeriksaan" },
        { id: "profil", icon: "👤", label: "Profil Saya" },
      ];

  nav.innerHTML = items
    .map(
      (item) => `
      <button class="nav-item ${state.currentView === item.id ? "active" : ""}" data-view="${item.id}">
        <span>${item.icon}</span>
        <span>${item.label}</span>
      </button>
    `
    )
    .join("");

  nav.querySelectorAll(".nav-item").forEach((btn) => {
    btn.addEventListener("click", () => navigateTo(btn.dataset.view));
  });
}

function navigateTo(viewId, opts = {}) {
  state.currentView = viewId;
  if (opts.cowId) state.preselectedCowId = opts.cowId;
  if (opts.filterStatus !== undefined) state.aiFilterStatus = opts.filterStatus;

  document.querySelectorAll(".nav-item").forEach((el) => {
    el.classList.toggle("active", el.dataset.view === viewId);
  });

  renderCurrentView();
}

function renderCurrentView() {
  const isOwner = state.user.role === "owner";
  const titleEl = document.getElementById("page-title");
  const subEl = document.getElementById("page-subtitle");

  if (state.currentView === "dashboard") {
    if (isOwner) {
      titleEl.textContent = "Dashboard Perawat & Owner";
      subEl.textContent = `Halo, ${state.user.name}! Kelola rekomendasi AI dan perawatan sapi.`;
      renderOwnerDashboard();
    } else {
      titleEl.textContent = "Dashboard Peternak";
      subEl.textContent = `Halo, ${state.user.name}! Ini ringkasan aktivitas hari ini.`;
      renderPeternakDashboard();
    }
  } else if (state.currentView === "pemeriksaan") {
    titleEl.textContent = "Tambah Pemeriksaan Sapi";
    subEl.textContent = "Isi data pemeriksaan awal sapi untuk dianalisis oleh AI Random Forest.";
    renderExamFormView();
  } else if (state.currentView === "rekomendasi" || state.currentView === "riwayat") {
    titleEl.textContent = isOwner ? "Rekomendasi AI & Verifikasi" : "Riwayat Pemeriksaan Sapi";
    subEl.textContent = isOwner
      ? "Daftar hasil klasifikasi Random Forest yang memerlukan verifikasi."
      : "Pantau status pemeriksaan dan rekomendasi perawatan dari perawat.";
    renderExaminationsListView(false);
  } else if (state.currentView === "perawatan") {
    titleEl.textContent = "Perawatan Sapi";
    subEl.textContent = "Daftar sapi yang sedang dalam perawatan dan perawatan selesai.";
    renderExaminationsListView(true);
  } else if (state.currentView === "sapi") {
    titleEl.textContent = "Data Sapi Perah";
    subEl.textContent = isOwner
      ? "Kelola seluruh data sapi perah di peternakan Anda."
      : "Lihat daftar dan kondisi kesehatan sapi perah.";
    renderCowsView();
  } else if (state.currentView === "akun") {
    titleEl.textContent = "Data Akun Pengguna";
    subEl.textContent = "Kelola akun Owner dan Pegawai/Peternak yang terdaftar.";
    renderUsersView();
  } else if (state.currentView === "profil") {
    titleEl.textContent = "Profil Saya";
    subEl.textContent = "Informasi akun dan detail peternakan Anda.";
    renderProfileView();
  }
}

// ==================== VIEW: DASHBOARD PETERNAK (PAGE 10) ====================
function renderPeternakDashboard() {
  const container = document.getElementById("view-container");
  const d = state.dashboard || { stats: {}, recent_examinations: [], priority_cow: null };
  const pCow = d.priority_cow;
  const q = state.searchQuery.toLowerCase();
  const rows = state.examinations
    .filter((e) => !q || `${e.cow_code} ${e.cow_name} ${e.symptoms_summary}`.toLowerCase().includes(q))
    .slice(0, 6);

  container.innerHTML = `
    <div class="dashboard-grid">
      <div class="card">
        <div class="card-header">
          <h3 class="card-title">Pemeriksaan Terbaru</h3>
          <button class="card-link" onclick="navigateTo('riwayat')">Lihat semua &rarr;</button>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>ID Sapi</th>
                <th>Nama Sapi</th>
                <th>Gejala</th>
                <th>Tanggal</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              ${
                rows.length
                  ? rows
                      .map(
                        (r) => `
                <tr style="cursor:pointer" onclick="openExamDetail(${r.id})">
                  <td><strong>${r.cow_code}</strong></td>
                  <td>${r.cow_name}</td>
                  <td>${r.symptoms_summary}</td>
                  <td>${formatDateID(r.exam_date)}</td>
                  <td><span class="badge ${badgeClass(r.exam_status)}">${r.exam_status}</span></td>
                </tr>`
                      )
                      .join("")
                  : `<tr><td colspan="5" style="text-align:center;color:var(--text-muted)">Belum ada data pemeriksaan.</td></tr>`
              }
            </tbody>
          </table>
        </div>
      </div>

      <div class="side-stack">
        ${
          pCow
            ? `
        <div class="attention-card">
          <div class="attention-title">⚠️ Perlu Perhatian</div>
          <p class="attention-text">
            Sapi <strong>${pCow.cow_code} (${pCow.name})</strong> berstatus <strong>${pCow.current_status}</strong>. Segera lakukan pemeriksaan awal untuk menghindari keterlambatan penanganan mastitis.
          </p>
          <button class="btn btn-primary btn-block" onclick="navigateTo('pemeriksaan', { cowId: ${pCow.id} })">
            Periksa Sekarang &rarr;
          </button>
        </div>`
            : ""
        }

        <div class="card">
          <div class="card-header">
            <h3 class="card-title">Aksi Cepat</h3>
          </div>
          <div class="quick-actions-list">
            <button class="quick-action-btn" onclick="navigateTo('pemeriksaan')">
              <span>🔍</span> Tambah Pemeriksaan
            </button>
            <button class="quick-action-btn" onclick="navigateTo('sapi')">
              <span>🐄</span> Lihat Semua Sapi (${state.cows.length})
            </button>
            <button class="quick-action-btn" onclick="navigateTo('riwayat')">
              <span>📋</span> Riwayat Pemeriksaan
            </button>
          </div>
        </div>
      </div>
    </div>
  `;
}

// ==================== VIEW: DASHBOARD OWNER / PERAWAT (PAGE 11) ====================
function renderOwnerDashboard() {
  const container = document.getElementById("view-container");
  const d = state.dashboard || { stats: {}, model_metrics: {} };
  const s = d.stats;
  const m = d.model_metrics || {};
  const q = state.searchQuery.toLowerCase();

  const rows = state.examinations
    .filter((e) => !q || `${e.cow_code} ${e.cow_name} ${e.recommendation_summary}`.toLowerCase().includes(q))
    .slice(0, 6);

  container.innerHTML = `
    <div class="stats-grid-4">
      <div class="stat-card">
        <div class="stat-value">${s.total_rekomendasi || 0}</div>
        <div class="stat-label">Rekomendasi AI</div>
        <div class="stat-sub">${s.menunggu_verifikasi || 0} menunggu persetujuan</div>
      </div>
      <div class="stat-card accent-amber">
        <div class="stat-value">${s.perawatan_aktif || 0}</div>
        <div class="stat-label">Perawatan Aktif</div>
        <div class="stat-sub">${s.selesai || 0} perawatan selesai</div>
      </div>
      <div class="stat-card accent-green">
        <div class="stat-value">${s.disetujui || 0}</div>
        <div class="stat-label">Disetujui</div>
        <div class="stat-sub">dari ${s.total_rekomendasi || 0} rekomendasi masuk</div>
      </div>
      <div class="stat-card accent-red">
        <div class="stat-value">${s.ditolak || 0}</div>
        <div class="stat-label">Ditolak</div>
        <div class="stat-sub">alasan medis tidak sesuai</div>
      </div>
    </div>

    <div class="dashboard-grid">
      <div class="card">
        <div class="card-header">
          <h3 class="card-title">Rekomendasi AI Terbaru</h3>
          <button class="card-link" onclick="navigateTo('rekomendasi')">Lihat semua &rarr;</button>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>ID Sapi</th>
                <th>Nama Sapi</th>
                <th>Rekomendasi AI (Ringkasan)</th>
                <th>Akurasi AI</th>
                <th>Tanggal</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              ${rows
                .map(
                  (r) => `
                <tr style="cursor:pointer" onclick="openExamDetail(${r.id})">
                  <td><strong>${r.cow_code}</strong></td>
                  <td>${r.cow_name}</td>
                  <td>${r.recommendation_summary}</td>
                  <td><strong>${r.confidence_score}%</strong></td>
                  <td>${formatDateID(r.exam_date)}</td>
                  <td><span class="badge ${badgeClass(r.ai_status)}">${r.ai_status}</span></td>
                </tr>`
                )
                .join("")}
            </tbody>
          </table>
        </div>
      </div>

      <div class="side-stack">
        <div class="card ai-info-card">
          <div class="card-header">
            <h3 class="card-title">🤖 AI Random Forest</h3>
          </div>
          <p style="font-size:0.85rem;color:var(--text-muted);margin-bottom:12px;">
            Rekomendasi dibuat secara otomatis berdasarkan gejala sapi &amp; parameter susu menggunakan model Random Forest (${m.n_estimators || 150} pohon keputusan). Verifikasi sebelum tindakan.
          </p>
          <div class="summary-row">
            <span>Akurasi Model</span>
            <strong>${m.accuracy || 93.75}%</strong>
          </div>
          <div class="summary-row">
            <span>F1-Score</span>
            <strong>${m.f1_score || 93.15}%</strong>
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <h3 class="card-title">Ringkasan Perawatan</h3>
          </div>
          <div class="summary-row">
            <span>Menunggu Verifikasi</span>
            <strong style="color:#D97706">${s.menunggu_verifikasi || 0}</strong>
          </div>
          <div class="summary-row">
            <span>Sedang Dirawat</span>
            <strong style="color:var(--btn-primary)">${s.perawatan_aktif || 0}</strong>
          </div>
          <div class="summary-row">
            <span>Selesai</span>
            <strong style="color:#16A34A">${s.selesai || 0}</strong>
          </div>
          <div class="summary-row">
            <span>Total Pemeriksaan</span>
            <strong>${s.total_rekomendasi || 0}</strong>
          </div>
        </div>
      </div>
    </div>
  `;
}

// ==================== VIEW: TAMBAH PEMERIKSAAN SAPI (PAGE 10 BOTTOM) ====================
function renderExamFormView() {
  const container = document.getElementById("view-container");
  const today = new Date().toISOString().slice(0, 10);
  const selectedCowId = state.preselectedCowId || (state.cows[0] ? state.cows[0].id : "");

  container.innerHTML = `
    <div class="exam-layout">
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">Data Pemeriksaan</h3>
            <p style="font-size:0.82rem;color:var(--text-muted)">Isi formulir di bawah ini untuk mencatat pemeriksaan sapi dan menjalankan deteksi mastitis AI.</p>
          </div>
        </div>

        <form id="exam-form">
          <div class="form-group">
            <label for="exam-cow">Pilih Sapi *</label>
            <select id="exam-cow" required>
              ${state.cows
                .map(
                  (c) =>
                    `<option value="${c.id}" ${Number(selectedCowId) === c.id ? "selected" : ""}>${c.cow_code} - ${c.name} (${c.breed}, Peternak: ${c.owner_name})</option>`
                )
                .join("")}
            </select>
          </div>

          <div class="form-group">
            <label for="exam-date">Tanggal Pemeriksaan *</label>
            <input type="date" id="exam-date" value="${today}" required />
          </div>

          <div class="form-group">
            <label>Gejala yang Tampak * <span style="font-weight:400;color:var(--text-muted)">(Pilih semua gejala yang tampak pada sapi)</span></label>
            <div class="symptom-grid">
              ${SYMPTOMS.map(
                (sym) => `
                <label class="symptom-item">
                  <input type="checkbox" name="symptom" value="${sym.key}" />
                  <span>${sym.label}</span>
                </label>`
              ).join("")}
            </div>
          </div>

          <div class="milk-params-box">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
              <strong style="font-size:0.88rem;color:var(--btn-primary)">🧪 Parameter Fisikokimia Susu (Dataset Kaggle Random Forest)</strong>
              <label style="font-size:0.8rem;display:flex;align-items:center;gap:6px;cursor:pointer;">
                <input type="checkbox" id="auto-milk-toggle" checked />
                Kalibrasi otomatis sesuai gejala
              </label>
            </div>
            <div class="milk-params-grid" id="milk-inputs-grid">
              <div class="form-group" style="margin-bottom:0">
                <label for="ph-susu">Milk pH (normal 6.5 - 6.8)</label>
                <input type="number" step="0.01" id="ph-susu" value="6.65" disabled />
              </div>
              <div class="form-group" style="margin-bottom:0">
                <label for="suhu-susu">Milk Temperature (°C)</label>
                <input type="number" step="0.1" id="suhu-susu" value="35.5" disabled />
              </div>
              <div class="form-group" style="margin-bottom:0">
                <label for="konduktivitas">Milk Conductivity (mS/cm)</label>
                <input type="number" step="0.01" id="konduktivitas" value="4.69" disabled />
              </div>
              <div class="form-group" style="margin-bottom:0">
                <label for="sel-somatik">Somatic Cell Count (rb/mL)</label>
                <input type="number" step="10" id="sel-somatik" value="148" disabled />
              </div>
              <div class="form-group" style="margin-bottom:0">
                <label for="milk-yield">Milk Yield (Liter/hari)</label>
                <input type="number" step="0.1" id="milk-yield" value="20.2" disabled />
              </div>
              <div class="form-group" style="margin-bottom:0;display:flex;align-items:flex-end;">
                <label class="symptom-item" style="width:100%;padding:9px 12px;">
                  <input type="checkbox" id="milk-clotting" disabled />
                  <span>Clotting (Susu Menggumpal)</span>
                </label>
              </div>
            </div>
          </div>

          <div class="form-group" style="margin-top:16px">
            <label for="exam-notes">Catatan Tambahan</label>
            <textarea id="exam-notes" rows="3" placeholder="Tambahkan catatan observasi lain yang relevan..."></textarea>
          </div>

          <div style="display:flex;justify-content:flex-end;gap:10px;margin-top:18px;">
            <button type="button" class="btn btn-secondary" onclick="navigateTo('dashboard')">Batal</button>
            <button type="submit" class="btn btn-primary" id="submit-exam-btn">Kirim Pemeriksaan &rarr;</button>
          </div>
        </form>
      </div>

      <div class="card cow-detail-card" id="selected-cow-card">
        <!-- Updated dynamically -->
      </div>
    </div>
  `;

  const cowSelect = document.getElementById("exam-cow");
  const updateCowCard = () => {
    const cow = state.cows.find((c) => c.id === Number(cowSelect.value));
    const card = document.getElementById("selected-cow-card");
    if (!cow) {
      card.innerHTML = "<p>Pilih sapi untuk melihat detail.</p>";
      return;
    }
    card.innerHTML = `
      <div class="card-header" style="justify-content:center;margin-bottom:6px">
        <h3 class="card-title">Detail Sapi Terpilih</h3>
      </div>
      <img src="/static/img/cow-avatar.svg" alt="Ilustrasi Sapi" class="cow-detail-img" />
      <div class="cow-meta-list">
        <div class="cow-meta-row"><span>ID Sapi</span><span>${cow.cow_code}</span></div>
        <div class="cow-meta-row"><span>Nama</span><span>${cow.name}</span></div>
        <div class="cow-meta-row"><span>Ras</span><span>${cow.breed}</span></div>
        <div class="cow-meta-row"><span>Tanggal Lahir</span><span>${cow.birth_date}</span></div>
        <div class="cow-meta-row"><span>Pemeriksaan Terakhir</span><span>${formatDateID(cow.last_checked)}</span></div>
        <div class="cow-meta-row">
          <span>Status Saat Ini</span>
          <span class="badge ${badgeClass(cow.current_status)}">${cow.current_status}</span>
        </div>
      </div>
    `;
  };
  cowSelect.addEventListener("change", updateCowCard);
  updateCowCard();

  const autoToggle = document.getElementById("auto-milk-toggle");
  autoToggle.addEventListener("change", () => {
    const disabled = autoToggle.checked;
    ["ph-susu", "suhu-susu", "konduktivitas", "sel-somatik", "milk-yield", "milk-clotting"].forEach((id) => {
      document.getElementById(id).disabled = disabled;
    });
  });

  document.getElementById("exam-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = document.getElementById("submit-exam-btn");
    btn.disabled = true;
    btn.textContent = "Menganalisis dengan Random Forest...";

    const checkedSymptoms = Array.from(document.querySelectorAll('input[name="symptom"]:checked')).map(
      (el) => el.value
    );

    const payload = {
      cow_id: Number(cowSelect.value),
      exam_date: document.getElementById("exam-date").value,
      symptoms: checkedSymptoms,
      notes: document.getElementById("exam-notes").value,
      auto_milk_params: autoToggle.checked,
      ph_susu: Number(document.getElementById("ph-susu").value),
      suhu_susu: Number(document.getElementById("suhu-susu").value),
      konduktivitas_listrik: Number(document.getElementById("konduktivitas").value),
      sel_somatik: Number(document.getElementById("sel-somatik").value),
      milk_yield: Number(document.getElementById("milk-yield").value),
      clotting: document.getElementById("milk-clotting").checked ? 1 : 0,
    };

    try {
      const res = await api("/api/examinations", { method: "POST", body: JSON.stringify(payload) });
      await refreshAllData();
      showToast("Pemeriksaan berhasil disimpan & dianalisis AI!");
      showAiResultModal(res.examination, res.ai_result);
      navigateTo("dashboard");
    } catch (err) {
      showToast(err.message);
      btn.disabled = false;
      btn.textContent = "Kirim Pemeriksaan →";
    }
  });
}

function showAiResultModal(exam, ai) {
  const isMastitis = ai.prediction === 1;
  const stepsHtml = (ai.recommendation_steps || []).map((st) => `<li style="margin-bottom:6px">${st}</li>`).join("");

  openModal(
    `Hasil Analisis AI — ${exam.cow_code} (${exam.cow_name})`,
    `
      <div style="padding:14px;border-radius:12px;background:${isMastitis ? "#FEE2E2" : "#DCFCE7"};color:${isMastitis ? "#991B1B" : "#166534"};margin-bottom:16px;">
        <div style="font-size:0.8rem;font-weight:700;text-transform:uppercase">Klasifikasi Random Forest</div>
        <div style="font-size:1.25rem;font-weight:800;margin:4px 0">${ai.label}</div>
        <div style="font-size:0.86rem">Tingkat Keyakinan (Confidence): <strong>${ai.confidence_score}%</strong> • Kategori: <strong>${ai.severity}</strong></div>
      </div>

      <h4 style="margin-bottom:8px;font-size:0.95rem">Rekomendasi Perawatan Awal</h4>
      <ul style="padding-left:20px;font-size:0.88rem;color:var(--text-main);margin-bottom:14px;">
        ${stepsHtml}
      </ul>

      <div style="font-size:0.78rem;color:var(--text-muted);background:#F3F9FF;padding:10px 12px;border-radius:8px;border:1px solid var(--border)">
        ℹ️ ${ai.disclaimer}
      </div>
    `,
    `<button class="btn btn-primary" onclick="closeModal()">Mengerti</button>`
  );
}

// ==================== VIEW: REKOMENDASI AI / RIWAYAT / PERAWATAN ====================
function renderExaminationsListView(onlyTreatment) {
  const container = document.getElementById("view-container");
  const isOwner = state.user.role === "owner";
  const q = state.searchQuery.toLowerCase();

  let list = state.examinations;
  if (onlyTreatment) {
    list = list.filter((e) => e.ai_status === "Disetujui" || e.ai_status === "Selesai");
  } else if (state.aiFilterStatus) {
    list = list.filter((e) => e.ai_status === state.aiFilterStatus);
  }

  if (q) {
    list = list.filter((e) =>
      `${e.cow_code} ${e.cow_name} ${e.symptoms_summary} ${e.recommendation_summary}`.toLowerCase().includes(q)
    );
  }

  const filters = onlyTreatment ? ["", "Disetujui", "Selesai"] : ["", "Menunggu", "Disetujui", "Selesai", "Ditolak"];

  container.innerHTML = `
    <div class="filter-bar">
      ${filters
        .map(
          (st) => `
        <button class="filter-pill ${state.aiFilterStatus === st ? "active" : ""}" onclick="setAiFilter('${st}')">
          ${st === "" ? "Semua Status" : st}
        </button>`
        )
        .join("")}
    </div>

    <div class="card">
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>ID Sapi</th>
              <th>Nama Sapi</th>
              <th>Gejala</th>
              <th>Hasil AI</th>
              <th>Rekomendasi Perawatan</th>
              <th>Tanggal</th>
              <th>Status</th>
              <th>Aksi</th>
            </tr>
          </thead>
          <tbody>
            ${
              list.length
                ? list
                    .map(
                      (r) => `
              <tr>
                <td><strong>${r.cow_code}</strong></td>
                <td>${r.cow_name}</td>
                <td>${r.symptoms_summary}</td>
                <td>
                  <div style="font-weight:700;font-size:0.82rem">${r.ai_label}</div>
                  <div style="font-size:0.75rem;color:var(--text-muted)">Confidence: ${r.confidence_score}%</div>
                </td>
                <td>${r.recommendation_summary}</td>
                <td>${formatDateID(r.exam_date)}</td>
                <td><span class="badge ${badgeClass(r.ai_status)}">${r.ai_status}</span></td>
                <td>
                  <div style="display:flex;gap:6px;flex-wrap:wrap">
                    <button class="btn btn-secondary btn-sm" onclick="openExamDetail(${r.id})">Detail</button>
                    ${
                      isOwner && r.ai_status === "Menunggu"
                        ? `<button class="btn btn-success btn-sm" onclick="updateExamStatus(${r.id}, 'Disetujui')">Setujui</button>`
                        : ""
                    }
                    ${
                      isOwner && r.ai_status === "Disetujui"
                        ? `<button class="btn btn-primary btn-sm" onclick="updateExamStatus(${r.id}, 'Selesai')">Selesai</button>`
                        : ""
                    }
                  </div>
                </td>
              </tr>`
                    )
                    .join("")
                : `<tr><td colspan="8" style="text-align:center;color:var(--text-muted)">Tidak ada data yang sesuai.</td></tr>`
            }
          </tbody>
        </table>
      </div>
    </div>
  `;
}

function setAiFilter(st) {
  state.aiFilterStatus = st;
  renderCurrentView();
}

function openExamDetail(examId) {
  const ex = state.examinations.find((e) => e.id === examId);
  if (!ex) return;
  const isOwner = state.user.role === "owner";
  const stepsHtml = (ex.recommendation_steps || []).map((s) => `<li style="margin-bottom:5px">${s}</li>`).join("");

  const footerButtons = [];
  if (isOwner && ex.ai_status === "Menunggu") {
    footerButtons.push(`<button class="btn btn-danger" onclick="promptRejectExam(${ex.id})">Tolak</button>`);
    footerButtons.push(`<button class="btn btn-success" onclick="updateExamStatus(${ex.id}, 'Disetujui', true)">Setujui Perawatan</button>`);
  } else if (isOwner && ex.ai_status === "Disetujui") {
    footerButtons.push(`<button class="btn btn-primary" onclick="updateExamStatus(${ex.id}, 'Selesai', true)">Tandai Selesai</button>`);
  }
  footerButtons.push(`<button class="btn btn-secondary" onclick="closeModal()">Tutup</button>`);

  openModal(
    `Detail Pemeriksaan — ${ex.cow_code} (${ex.cow_name})`,
    `
      <div class="cow-meta-list" style="margin-bottom:14px">
        <div class="cow-meta-row"><span>Diperiksa Oleh</span><span>${ex.examined_by}</span></div>
        <div class="cow-meta-row"><span>Tanggal</span><span>${formatDateID(ex.exam_date)}</span></div>
        <div class="cow-meta-row"><span>Gejala</span><span>${ex.symptoms_summary}</span></div>
        <div class="cow-meta-row"><span>Parameter Susu</span><span>pH ${ex.ph_susu} • ${ex.suhu_susu}°C • ${ex.konduktivitas_listrik} mS/cm • SCC ${ex.sel_somatik} rb/mL</span></div>
        <div class="cow-meta-row"><span>Klasifikasi AI</span><span>${ex.ai_label} (${ex.confidence_score}%)</span></div>
        <div class="cow-meta-row"><span>Status Verifikasi</span><span class="badge ${badgeClass(ex.ai_status)}">${ex.ai_status}</span></div>
      </div>

      ${ex.notes ? `<p style="font-size:0.85rem;background:#F8FBFF;padding:10px;border-radius:8px;margin-bottom:12px"><strong>Catatan:</strong> ${ex.notes}</p>` : ""}
      ${ex.rejection_reason ? `<p style="font-size:0.85rem;background:#FEE2E2;color:#991B1B;padding:10px;border-radius:8px;margin-bottom:12px"><strong>Alasan Penolakan:</strong> ${ex.rejection_reason}</p>` : ""}

      <h4 style="font-size:0.92rem;margin-bottom:8px">Langkah Rekomendasi Perawatan</h4>
      <ul style="padding-left:20px;font-size:0.86rem">${stepsHtml}</ul>
    `,
    footerButtons.join("")
  );
}

async function updateExamStatus(examId, aiStatus, shouldCloseModal = false) {
  try {
    await api(`/api/examinations/${examId}/status`, {
      method: "PATCH",
      body: JSON.stringify({ ai_status: aiStatus }),
    });
    if (shouldCloseModal) closeModal();
    await refreshAllData();
    renderCurrentView();
    showToast(`Status rekomendasi diperbarui menjadi ${aiStatus}.`);
  } catch (err) {
    showToast(err.message);
  }
}

function promptRejectExam(examId) {
  openModal(
    "Tolak Rekomendasi AI",
    `
      <div class="form-group">
        <label for="reject-reason">Alasan Penolakan Medis *</label>
        <textarea id="reject-reason" rows="3" placeholder="Contoh: Gejala mengarah ke gangguan pencernaan ringan, tidak memerlukan antibiotik mastitis."></textarea>
      </div>
    `,
    `
      <button class="btn btn-secondary" onclick="closeModal()">Batal</button>
      <button class="btn btn-danger" onclick="confirmRejectExam(${examId})">Konfirmasi Tolak</button>
    `
  );
}

async function confirmRejectExam(examId) {
  const reason = document.getElementById("reject-reason").value.trim();
  if (!reason) {
    showToast("Mohon isi alasan penolakan.");
    return;
  }
  try {
    await api(`/api/examinations/${examId}/status`, {
      method: "PATCH",
      body: JSON.stringify({ ai_status: "Ditolak", rejection_reason: reason }),
    });
    closeModal();
    await refreshAllData();
    renderCurrentView();
    showToast("Rekomendasi ditolak.");
  } catch (err) {
    showToast(err.message);
  }
}

// ==================== VIEW: DATA SAPI ====================
function renderCowsView() {
  const container = document.getElementById("view-container");
  const isOwner = state.user.role === "owner";
  const q = state.searchQuery.toLowerCase();
  const cows = state.cows.filter(
    (c) => !q || `${c.cow_code} ${c.name} ${c.breed} ${c.owner_name}`.toLowerCase().includes(q)
  );

  container.innerHTML = `
    <div class="card">
      <div class="card-header">
        <h3 class="card-title">Daftar Sapi Perah (${cows.length})</h3>
        ${isOwner ? `<button class="btn btn-primary btn-sm" onclick="openCowFormModal()">+ Tambah Sapi</button>` : ""}
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>ID Sapi</th>
              <th>Nama</th>
              <th>Ras</th>
              <th>Tanggal Lahir</th>
              <th>Produksi (L/hari)</th>
              <th>Pemeriksaan Terakhir</th>
              <th>Status</th>
              <th>Aksi</th>
            </tr>
          </thead>
          <tbody>
            ${cows
              .map(
                (c) => `
              <tr>
                <td><strong>${c.cow_code}</strong></td>
                <td>${c.name}</td>
                <td>${c.breed}</td>
                <td>${c.birth_date}</td>
                <td>${c.milk_yield_liters} L</td>
                <td>${formatDateID(c.last_checked)}</td>
                <td><span class="badge ${badgeClass(c.current_status)}">${c.current_status}</span></td>
                <td>
                  <div style="display:flex;gap:6px">
                    <button class="btn btn-secondary btn-sm" onclick="navigateTo('pemeriksaan', { cowId: ${c.id} })">Periksa</button>
                    ${isOwner ? `<button class="btn btn-primary btn-sm" onclick="openCowFormModal(${c.id})">Edit</button>` : ""}
                    ${isOwner ? `<button class="btn btn-danger btn-sm" onclick="deleteCow(${c.id}, '${c.name}')">Hapus</button>` : ""}
                  </div>
                </td>
              </tr>`
              )
              .join("")}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

function openCowFormModal(cowId = null) {
  const cow = cowId ? state.cows.find((c) => c.id === cowId) : null;
  openModal(
    cow ? `Edit Data Sapi (${cow.cow_code})` : "Tambah Data Sapi Baru",
    `
      <div class="form-group">
        <label>ID Sapi *</label>
        <input type="text" id="cow-code" value="${cow ? cow.cow_code : ""}" placeholder="Contoh: A009" ${cow ? "disabled" : ""} />
      </div>
      <div class="form-group">
        <label>Nama Sapi *</label>
        <input type="text" id="cow-name" value="${cow ? cow.name : ""}" placeholder="Contoh: Clara" />
      </div>
      <div class="form-group">
        <label>Ras Sapi</label>
        <input type="text" id="cow-breed" value="${cow ? cow.breed : "FH - Fries Holland"}" />
      </div>
      <div class="form-group">
        <label>Tanggal Lahir *</label>
        <input type="text" id="cow-birth" value="${cow ? cow.birth_date : ""}" placeholder="Contoh: 10 Mei 2022" />
      </div>
      <div class="form-group">
        <label>Rata-rata Produksi Susu (Liter/hari)</label>
        <input type="number" step="0.1" id="cow-yield" value="${cow ? cow.milk_yield_liters : 21.5}" />
      </div>
    `,
    `
      <button class="btn btn-secondary" onclick="closeModal()">Batal</button>
      <button class="btn btn-primary" onclick="saveCow(${cowId || "null"})">Simpan Data</button>
    `
  );
}

async function saveCow(cowId) {
  const payload = {
    cow_code: document.getElementById("cow-code").value,
    name: document.getElementById("cow-name").value,
    breed: document.getElementById("cow-breed").value,
    birth_date: document.getElementById("cow-birth").value,
    milk_yield_liters: Number(document.getElementById("cow-yield").value),
  };
  try {
    if (cowId) {
      await api(`/api/cows/${cowId}`, { method: "PUT", body: JSON.stringify(payload) });
      showToast("Data sapi diperbarui.");
    } else {
      await api("/api/cows", { method: "POST", body: JSON.stringify(payload) });
      showToast("Sapi baru berhasil ditambahkan.");
    }
    closeModal();
    await refreshAllData();
    renderCurrentView();
  } catch (err) {
    showToast(err.message);
  }
}

async function deleteCow(cowId, name) {
  if (!confirm(`Hapus data sapi ${name}?`)) return;
  try {
    await api(`/api/cows/${cowId}`, { method: "DELETE" });
    await refreshAllData();
    renderCurrentView();
    showToast(`Data sapi ${name} dihapus.`);
  } catch (err) {
    showToast(err.message);
  }
}

// ==================== VIEW: DATA AKUN (OWNER ONLY) ====================
function renderUsersView() {
  const container = document.getElementById("view-container");
  container.innerHTML = `
    <div class="card">
      <div class="card-header">
        <h3 class="card-title">Daftar Akun Pengguna (${state.users.length})</h3>
        <button class="btn btn-primary btn-sm" onclick="openUserFormModal()">+ Tambah Akun Pegawai</button>
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Nama</th>
              <th>Email</th>
              <th>Peran</th>
              <th>No. Telepon</th>
              <th>Peternakan</th>
              <th>Aksi</th>
            </tr>
          </thead>
          <tbody>
            ${state.users
              .map(
                (u) => `
              <tr>
                <td><strong>${u.name}</strong></td>
                <td>${u.email}</td>
                <td><span class="badge ${u.role === "owner" ? "badge-disetujui" : "badge-selesai"}">${u.role_label}</span></td>
                <td>${u.phone || "-"}</td>
                <td>${u.farm_name}</td>
                <td><button class="btn btn-secondary btn-sm" onclick="openUserFormModal(${u.id})">Ubah</button></td>
              </tr>`
              )
              .join("")}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

function openUserFormModal(userId = null) {
  const u = userId ? state.users.find((x) => x.id === userId) : null;
  openModal(
    u ? `Ubah Akun — ${u.name}` : "Daftarkan Akun Baru",
    `
      <div class="form-group">
        <label>Nama Lengkap *</label>
        <input type="text" id="usr-name" value="${u ? u.name : ""}" />
      </div>
      ${
        !u
          ? `
      <div class="form-group">
        <label>Alamat Email *</label>
        <input type="email" id="usr-email" placeholder="pegawai@dairyconnect.id" />
      </div>
      <div class="form-group">
        <label>Kata Sandi Awal *</label>
        <input type="password" id="usr-password" value="pegawai123" />
      </div>`
          : ""
      }
      <div class="form-group">
        <label>Peran</label>
        <select id="usr-role">
          <option value="pegawai" ${!u || u.role === "pegawai" ? "selected" : ""}>Peternak (Pegawai)</option>
          <option value="owner" ${u && u.role === "owner" ? "selected" : ""}>Owner / Perawat</option>
        </select>
      </div>
      <div class="form-group">
        <label>No. Telepon</label>
        <input type="text" id="usr-phone" value="${u ? u.phone : ""}" />
      </div>
    `,
    `
      <button class="btn btn-secondary" onclick="closeModal()">Batal</button>
      <button class="btn btn-primary" onclick="saveUser(${userId || "null"})">Simpan Akun</button>
    `
  );
}

async function saveUser(userId) {
  const payload = {
    name: document.getElementById("usr-name").value,
    role: document.getElementById("usr-role").value,
    phone: document.getElementById("usr-phone").value,
  };
  if (!userId) {
    payload.email = document.getElementById("usr-email").value;
    payload.password = document.getElementById("usr-password").value;
  }
  try {
    if (userId) {
      await api(`/api/users/${userId}`, { method: "PUT", body: JSON.stringify(payload) });
      showToast("Akun berhasil diperbarui.");
    } else {
      await api("/api/users", { method: "POST", body: JSON.stringify(payload) });
      showToast("Akun baru berhasil dibuat.");
    }
    closeModal();
    await refreshAllData();
    renderCurrentView();
  } catch (err) {
    showToast(err.message);
  }
}

// ==================== VIEW: PROFIL SAYA ====================
function renderProfileView() {
  const container = document.getElementById("view-container");
  const u = state.user;
  container.innerHTML = `
    <div class="card" style="max-width:620px">
      <div class="card-header">
        <h3 class="card-title">Informasi Profil</h3>
      </div>
      <form id="profile-form">
        <div class="form-group">
          <label>Nama Lengkap</label>
          <input type="text" id="prof-name" value="${u.name}" required />
        </div>
        <div class="form-group">
          <label>Email</label>
          <input type="email" value="${u.email}" disabled />
        </div>
        <div class="form-group">
          <label>Peran</label>
          <input type="text" value="${u.role_label}" disabled />
        </div>
        <div class="form-group">
          <label>No. Telepon</label>
          <input type="text" id="prof-phone" value="${u.phone || ""}" />
        </div>
        <div class="form-group">
          <label>Nama Peternakan</label>
          <input type="text" id="prof-farm" value="${u.farm_name || ""}" />
        </div>
        <button type="submit" class="btn btn-primary">Simpan Perubahan</button>
      </form>
    </div>
  `;

  document.getElementById("profile-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      const res = await api(`/api/users/${u.id}`, {
        method: "PUT",
        body: JSON.stringify({
          name: document.getElementById("prof-name").value,
          phone: document.getElementById("prof-phone").value,
          farm_name: document.getElementById("prof-farm").value,
        }),
      });
      state.user = res.user;
      document.getElementById("sidebar-user-name").textContent = state.user.name;
      showToast("Profil berhasil diperbarui.");
    } catch (err) {
      showToast(err.message);
    }
  });
}

// ==================== EVENT LISTENERS ====================
document.addEventListener("DOMContentLoaded", () => {
  initApp();

  document.getElementById("toggle-password").addEventListener("click", () => {
    const pw = document.getElementById("login-password");
    pw.type = pw.type === "password" ? "text" : "password";
  });

  document.getElementById("forgot-pw-link").addEventListener("click", (e) => {
    e.preventDefault();
    openModal(
      "Lupa Kata Sandi",
      `<p style="font-size:0.9rem;color:var(--text-muted)">Silakan hubungi <strong>Owner Peternakan</strong> untuk mereset kata sandi akun Anda, atau gunakan tombol masuk cepat di halaman login untuk demo.<br/><br/>Akun Demo:<br/>• Owner: <code>owner@dairyconnect.id</code> / <code>owner123</code><br/>• Pegawai: <code>peternak@dairyconnect.id</code> / <code>pegawai123</code></p>`,
      `<button class="btn btn-primary" onclick="closeModal()">Tutup</button>`
    );
  });

  document.getElementById("login-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const errEl = document.getElementById("login-error");
    errEl.classList.add("hidden");
    try {
      const res = await api("/api/login", {
        method: "POST",
        body: JSON.stringify({
          email: document.getElementById("login-email").value,
          password: document.getElementById("login-password").value,
        }),
      });
      state.user = res.user;
      await enterApp();
    } catch (err) {
      errEl.textContent = err.message;
      errEl.classList.remove("hidden");
    }
  });

  document.getElementById("quick-owner-btn").addEventListener("click", async () => {
    try {
      const res = await api("/api/login", {
        method: "POST",
        body: JSON.stringify({ quick_role: "owner" }),
      });
      state.user = res.user;
      await enterApp();
    } catch (err) {
      showToast(err.message);
    }
  });

  document.getElementById("quick-pegawai-btn").addEventListener("click", async () => {
    try {
      const res = await api("/api/login", {
        method: "POST",
        body: JSON.stringify({ quick_role: "pegawai" }),
      });
      state.user = res.user;
      await enterApp();
    } catch (err) {
      showToast(err.message);
    }
  });

  document.getElementById("logout-btn").addEventListener("click", async () => {
    await api("/api/logout", { method: "POST" });
    state.user = null;
    showLogin();
  });

  document.getElementById("topbar-add-exam-btn").addEventListener("click", () => {
    navigateTo("pemeriksaan");
  });

  document.getElementById("global-search").addEventListener("input", (e) => {
    state.searchQuery = e.target.value;
    renderCurrentView();
  });

  document.getElementById("modal-close-btn").addEventListener("click", closeModal);
  document.getElementById("modal-overlay").addEventListener("click", (e) => {
    if (e.target.id === "modal-overlay") closeModal();
  });
});
