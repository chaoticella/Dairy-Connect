/**
 * DairyConnect — Frontend SPA
 * Presentation Layer: mengkonsumsi REST API dari Flask (app.py)
 */

// =====================================================================
// STATE
// =====================================================================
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
  { key: "demam_tinggi",           label: "Demam tinggi (suhu > 39.5°C)" },
  { key: "produksi_susu_turun",    label: "Produksi susu menurun drastis" },
  { key: "nafsu_makan_berkurang",  label: "Nafsu makan berkurang" },
  { key: "pembengkakan_ambing",    label: "Pembengkakan pada ambing" },
  { key: "lemas",                  label: "Lemas / lesu tidak beraktivitas" },
  { key: "diare",                  label: "Diare atau feses encer" },
  { key: "mata_berair",            label: "Mata berair / kemerahan" },
  { key: "batuk",                  label: "Batuk berulang" },
  { key: "luka_fisik",             label: "Luka fisik pada tubuh" },
  { key: "pernapasan_tidak_normal",label: "Pernapasan tidak normal" },
];

// =====================================================================
// CONFIG
// =====================================================================
// Kalau dibuka via Live Server (port 5500), arahkan API ke Flask (port 5000).
// Kalau dibuka langsung via Flask (port 5000), pakai path relatif saja.
const API_BASE = window.location.port === "5500" || window.location.port === "5501"
  ? "http://127.0.0.1:5000"
  : "";

// =====================================================================
// HELPERS
// =====================================================================
async function api(url, options = {}) {
  const res = await fetch(API_BASE + url, {
    credentials: "include",
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Terjadi kesalahan pada server.");
  return data;
}

function showToast(message, type = "default") {
  const toast = document.getElementById("toast");
  toast.textContent = message;
  toast.className = "toast";
  if (type === "success") toast.style.background = "#15803d";
  else if (type === "error") toast.style.background = "#dc2626";
  else toast.style.background = "";
  toast.classList.remove("hidden");
  clearTimeout(window._toastTimer);
  window._toastTimer = setTimeout(() => toast.classList.add("hidden"), 3400);
}

function statusBadgeClass(status) {
  const s = (status || "").toLowerCase();
  if (s.includes("sehat") || s.includes("selesai") || s.includes("normal")) return "badge-green";
  if (s.includes("mastitis") || s.includes("ditolak"))                       return "badge-red";
  if (s.includes("menunggu") || s.includes("terkirim"))                      return "badge-amber";
  if (s.includes("disetujui") || s.includes("diproses"))                     return "badge-blue";
  return "badge-blue";
}

function fmtDate(dateStr) {
  if (!dateStr || dateStr === "-") return "-";
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return dateStr;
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

// =====================================================================
// AUTH & INIT
// =====================================================================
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
    if (me.user) { state.user = me.user; enterApp(); }
    else showLogin();
  } catch (_) { showLogin(); }
}

function showLogin() {
  document.getElementById("login-view").classList.remove("hidden");
  document.getElementById("app-shell").classList.add("hidden");
}

async function enterApp() {
  document.getElementById("login-view").classList.add("hidden");
  document.getElementById("app-shell").classList.remove("hidden");

  const initials = state.user.name.split(" ").map(p => p[0]).slice(0, 2).join("").toUpperCase();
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
  state.dashboard  = dashData;
  state.cows       = cowsData.cows       || [];
  state.examinations = examsData.examinations || [];

  if (state.user.role === "owner") {
    const ud = await api("/api/users");
    state.users = ud.users || [];
  }
}

// =====================================================================
// NAVIGATION
// =====================================================================
function buildSidebarNav() {
  const nav = document.getElementById("sidebar-nav");
  const isOwner = state.user.role === "owner";

  const items = isOwner
    ? [
        { id: "dashboard",   img: "static/img/ai-assistant.png",  label: "Dashboard" },
        { id: "sapi",        img: "static/img/sapi.png",          label: "Data Sapi" },
        { id: "rekomendasi", img: "static/img/mastitis.png",      label: "Deteksi Mastitis" },
        { id: "perawatan",   img: "static/img/perawatan.png",    label: "Perawatan" },
        { id: "arsip",       img: "static/img/perawatan.png",    label: "Arsip" },
        { id: "akun",         img: "static/img/manajemen akun.png",   label: "Kelola Akun"     },
        { id: "profil",       img: "static/img/pengaturan.png",       label: "Pengaturan"      },
      ]
    : [
        { id: "dashboard",    img: "static/img/ai-assistant.png",    label: "Dashboard"       },
        { id: "sapi",         img: "static/img/sapi.png",             label: "Data Sapi"       },
        { id: "pemeriksaan",  img: "static/img/pemeriksaan.png",      label: "Pemeriksaan"     },
        { id: "rekomendasi",  img: "static/img/mastitis.png",         label: "Deteksi Mastitis"},
        { id: "riwayat",      img: "static/img/perawatan.png",        label: "Riwayat"         },
        { id: "profil",       img: "static/img/pengaturan.png",       label: "Pengaturan"      },
      ];

  nav.innerHTML = items.map(item => `
    <button class="nav-item ${state.currentView === item.id ? "active" : ""}" data-view="${item.id}">
      <img src="${item.img}" alt="" class="nav-icon-img" />
      <span>${item.label}</span>
    </button>
  `).join("");

  nav.querySelectorAll(".nav-item").forEach(btn =>
    btn.addEventListener("click", () => navigateTo(btn.dataset.view))
  );
}

function navigateTo(viewId, opts = {}) {
  state.currentView = viewId;
  if (opts.cowId !== undefined) state.preselectedCowId = opts.cowId;
  if (opts.filterStatus !== undefined) state.aiFilterStatus = opts.filterStatus;

  document.querySelectorAll(".nav-item").forEach(el =>
    el.classList.toggle("active", el.dataset.view === viewId)
  );
  renderCurrentView();
}

function renderCurrentView() {
  const isOwner = state.user.role === "owner";
  const titleEl = document.getElementById("page-title");
  const breadEl = document.getElementById("page-breadcrumb");

  const viewMap = {
    dashboard:   isOwner ? ["Dashboard", "Beranda / Dashboard"]                           : ["Dashboard", "Beranda / Dashboard"],
    sapi:        ["Data Sapi", "Beranda / Data Sapi"],
    pemeriksaan: ["Tambah Pemeriksaan", "Pemeriksaan / Tambah Baru"],
    rekomendasi: ["Deteksi Mastitis", "Beranda / Deteksi Mastitis"],
    perawatan:   ["Perawatan Sapi", "Beranda / Perawatan"],
    riwayat:     ["Riwayat Pemeriksaan", "Beranda / Riwayat"],
    akun:        ["Kelola Akun", "Pengaturan / Akun Pengguna"],
    profil:      ["Pengaturan", "Beranda / Pengaturan"],
    arsip:       ["Arsip Data", "Pengelolaan Data / Arsip"],
  };

  const [title, bread] = viewMap[state.currentView] || ["Dashboard", "Beranda"];
  titleEl.textContent = title;
  breadEl.textContent = bread;

  const v = state.currentView;
  if (v === "dashboard")   isOwner ? renderOwnerDashboard() : renderPeternakDashboard();
  else if (v === "sapi")        renderCowsView();
  else if (v === "pemeriksaan") renderExamFormView();
  else if (v === "rekomendasi") renderExaminationsListView(false);
  else if (v === "perawatan")   renderExaminationsListView(true);
  else if (v === "arsip")       renderArchiveView();
  else if (v === "riwayat")     renderExaminationsListView(false);
  else if (v === "akun")        renderUsersView();
  else if (v === "profil")      renderProfileView();
}

// =====================================================================
// VIEW: DASHBOARD — PETERNAK (Pegawai)
// =====================================================================
function renderPeternakDashboard() {
  const container = document.getElementById("view-container");
  const d = state.dashboard || { stats: {} };
  const s = d.stats || {};

  const totalSapi    = state.cows.length;
  const positifCount = state.examinations.filter(e => e.ai_prediction === 1).length;
  const hariIni      = state.examinations.filter(e => e.exam_date === new Date().toISOString().slice(0,10)).length;
  const menunggu     = state.examinations.filter(e => e.ai_status === "Menunggu").length;
  const pct          = totalSapi ? Math.round((positifCount / totalSapi) * 100) : 0;

  const recentRows = state.examinations.slice(0, 5);

  // Health breakdown — hanya Sehat dan Mastitis
  const sehat    = state.cows.filter(c => c.current_status === "Sehat").length;
  const mastitis = state.cows.filter(c => c.current_status === "Mastitis").length;
  const sehatPct    = totalSapi ? Math.round(sehat    / totalSapi * 100) : 0;
  const mastitisPct = totalSapi ? Math.round(mastitis / totalSapi * 100) : 0;

  // Recent alerts
  const alerts = state.examinations
    .filter(e => e.ai_prediction === 1 || e.ai_status === "Menunggu")
    .slice(0, 4);

  container.innerHTML = `
    <div class="stats-row">
      <div class="stat-card">
        <div class="stat-card-left">
          <div class="stat-card-label">Total Sapi</div>
          <div class="stat-card-value">${totalSapi}</div>
          <div class="stat-card-sub green">+12 bulan ini</div>
        </div>
        <div class="stat-card-icon stat-icon-green"><img src="static/img/sapi.png" alt="" class="stat-icon-img" /></div>
      </div>
      <div class="stat-card">
        <div class="stat-card-left">
          <div class="stat-card-label">Pemeriksaan Hari Ini</div>
          <div class="stat-card-value">${hariIni || state.examinations.length}</div>
          <div class="stat-card-sub amber">${menunggu} menunggu</div>
        </div>
        <div class="stat-card-icon stat-icon-blue"><img src="static/img/pemeriksaan.png" alt="" class="stat-icon-img" /></div>
      </div>
      <div class="stat-card">
        <div class="stat-card-left">
          <div class="stat-card-label">Positif Mastitis</div>
          <div class="stat-card-value">${positifCount}</div>
          <div class="stat-card-sub ${pct >= 10 ? "red" : "amber"}">${pct}% dari total ${pct >= 10 ? "⚠" : ""}</div>
        </div>
        <div class="stat-card-icon stat-icon-red"><img src="static/img/mastitis.png" alt="" class="stat-icon-img" /></div>
      </div>
      <div class="stat-card">
        <div class="stat-card-left">
          <div class="stat-card-label">Akurasi Model</div>
          <div class="stat-card-value" style="color:var(--navy)">${d.model_metrics && d.model_metrics.accuracy ? d.model_metrics.accuracy : 95.2}%</div>
          <div class="stat-card-sub navy">Random Forest</div>
        </div>
        <div class="stat-card-icon stat-icon-amber"><img src="static/img/ai-assistant.png" alt="" class="stat-icon-img" /></div>
      </div>
    </div>

    <div class="dashboard-grid">
      <!-- Main: Pemeriksaan Terbaru -->
      <div class="card">
        <div style="padding:18px 22px 14px; display:flex; align-items:center; justify-content:space-between;">
          <div class="card-title">Pemeriksaan Terbaru</div>
          <button class="btn btn-primary btn-sm" onclick="navigateTo('rekomendasi')">Lihat Semua</button>
        </div>
        <div class="table-container">
          <table>
            <thead>
              <tr>
                <th>ID Sapi</th>
                <th>Tanggal</th>
                <th>pH Susu</th>
                <th>SCC</th>
                <th>Status</th>
                <th>Tindakan</th>
              </tr>
            </thead>
            <tbody>
              ${recentRows.length
                ? recentRows.map(r => `
                    <tr>
                      <td><strong>${r.cow_code}</strong></td>
                      <td>${fmtDate(r.exam_date)}</td>
                      <td>${r.ph_susu}</td>
                      <td>${Number(r.sel_somatik).toLocaleString("id-ID")}</td>
                      <td><span class="badge ${r.ai_prediction === 1 ? "badge-red" : "badge-green"}">${r.ai_prediction === 1 ? "Mastitis" : "Sehat"}</span></td>
                      <td><button class="btn btn-primary btn-sm" onclick="openExamDetail(${r.id})">Detail</button></td>
                    </tr>`).join("")
                : `<tr><td colspan="6" class="text-center text-muted" style="padding:24px">Belum ada data pemeriksaan.</td></tr>`
              }
            </tbody>
          </table>
        </div>
      </div>

      <!-- Side: Status Sapi + Peringatan -->
      <div class="flex-col gap-4" style="display:flex;flex-direction:column;gap:16px;">
        <div class="card card-body">
          <div class="card-title mb-3" style="margin-bottom:14px;display:flex;align-items:center;gap:8px;"><img src="static/img/sapi.png" alt="" style="width:18px;height:18px;object-fit:contain;"> Status Kesehatan Sapi</div>
          <div class="health-bar-row">
            <div class="health-bar-label">
              <span>Sehat</span>
              <span class="text-green font-bold">${sehatPct}% (${sehat} sapi)</span>
            </div>
            <div class="health-bar-track">
              <div class="health-bar-fill" style="width:${sehatPct}%;background:#16a34a;"></div>
            </div>
          </div>
          <div class="health-bar-row" style="margin-bottom:0">
            <div class="health-bar-label">
              <span>Mastitis</span>
              <span class="text-red font-bold">${mastitisPct}% (${mastitis} sapi)</span>
            </div>
            <div class="health-bar-track">
              <div class="health-bar-fill" style="width:${mastitisPct}%;background:#dc2626;"></div>
            </div>
          </div>
        </div>

        <div class="card card-body">
          <div class="card-title mb-3" style="margin-bottom:12px;display:flex;align-items:center;gap:8px;"><img src="static/img/mastitis.png" alt="" style="width:18px;height:18px;object-fit:contain;"> Peringatan Terbaru</div>
          ${alerts.length
            ? alerts.map((e, i) => `
                <div class="alert-item">
                  <div class="alert-dot ${e.ai_prediction === 1 ? "red" : "amber"}"></div>
                  <div>
                    <div style="font-size:0.82rem;font-weight:600">${e.cow_code} ${e.ai_prediction === 1 ? "terdeteksi positif Mastitis" : "menunggu pemeriksaan"} (SCC ${Number(e.sel_somatik).toLocaleString("id-ID")})</div>
                    <div class="alert-time">${i === 0 ? "10 menit lalu" : i === 1 ? "2 jam lalu" : i === 2 ? "4 jam lalu" : "6 jam lalu"}</div>
                  </div>
                </div>`).join("")
            : `<p class="text-muted text-sm">Tidak ada peringatan aktif.</p>`
          }
        </div>
      </div>
    </div>
  `;
}

// =====================================================================
// VIEW: DASHBOARD — OWNER
// =====================================================================
function renderOwnerDashboard() {
  renderPeternakDashboard();
 }

// =====================================================================
// VIEW: TAMBAH PEMERIKSAAN
// =====================================================================
function renderExamFormView() {
  const container = document.getElementById("view-container");
  const today = new Date().toISOString().slice(0, 10);
  const selCowId = state.preselectedCowId || (state.cows[0] ? state.cows[0].id : "");

  container.innerHTML = `
    <div class="exam-layout">

      <!-- Left: Form -->
      <div style="display:flex;flex-direction:column;gap:16px;">

        <!-- Informasi Dasar -->
        <div class="card card-body">
          <div class="section-label"><img src="static/img/sapi.png" alt="" style="width:14px;height:14px;object-fit:contain;filter:none;"> Informasi Dasar</div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;">
            <div class="form-group">
              <label>Pilih Sapi</label>
              <select id="exam-cow" class="form-control">
                ${state.cows.map(c =>
                  `<option value="${c.id}" ${Number(selCowId) === c.id ? "selected" : ""}>${c.cow_code} - ${c.name} (${c.breed})</option>`
                ).join("")}
              </select>
            </div>
            <div class="form-group">
              <label>Tanggal Pemeriksaan</label>
              <input type="date" id="exam-date" class="form-control" value="${today}" />
            </div>
            <div class="form-group">
              <label>Petugas Pemeriksa</label>
              <input type="text" id="exam-officer" class="form-control" value="${state.user.name}" readonly style="background:#f8fafc;" />
            </div>
          </div>
        </div>

        <!-- Parameter Susu -->
        <div class="card card-body">
          <div class="section-label"><img src="static/img/pemeriksaan.png" alt="" style="width:14px;height:14px;object-fit:contain;filter:none;"> Parameter Susu</div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;">
            <div class="form-group">
              <label>Temperatur Susu / <em>Milk_Temperature</em> <span class="param-unit">(°C)</span></label>
              <input type="number" id="suhu-susu" class="form-control" step="0.1" value="35.5" min="30" max="45" />
              <span class="input-hint">Normal: 34–37 °C</span>
            </div>
            <div class="form-group">
              <label>Keasaman Susu / <em>Milk_pH</em> <span class="param-unit">(unit, 0–14)</span></label>
              <input type="number" id="ph-susu" class="form-control" step="0.01" value="6.65" min="4" max="9" />
              <span class="input-hint warn" id="ph-hint" style="display:none">⚠ Di luar normal (6.4–6.8)</span>
              <span class="input-hint" style="margin-top:2px">Normal: 6.4–6.8</span>
            </div>
            <div class="form-group">
              <label>Konduktivitas Listrik / <em>Milk_Conductivity</em> <span class="param-unit">(mS/cm)</span></label>
              <input type="number" id="konduktivitas" class="form-control" step="0.01" value="4.69" min="0" max="20" />
              <span class="input-hint">Normal: 4–6 mS/cm</span>
            </div>
            <div class="form-group">
              <label>Hari Laktasi / <em>Day</em> <span class="param-unit">(hari ke-laktasi, 1–305)</span></label>
              <input type="number" id="day-laktasi" class="form-control" step="1" value="15" min="1" max="305" />
              <span class="input-hint">Hari ke berapa dalam siklus laktasi</span>
            </div>
          </div>
        </div>

        <!-- Data Produksi -->
        <div class="card card-body">
          <div class="section-label"><img src="static/img/ai-assistant.png" alt="" style="width:14px;height:14px;object-fit:contain;filter:none;"> Data Produksi</div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;">
            <div class="form-group">
              <label>Jumlah Sel Somatik / <em>Somatic_Cell_Count</em> <span class="param-unit">(sel/mL × 10³)</span></label>
              <input type="number" id="sel-somatik" class="form-control" step="1" value="148" min="0" />
              <span class="input-hint danger" id="scc-hint" style="display:none">⚠ Di atas batas normal (200.000 sel/mL)</span>
              <span class="input-hint">Normal: &lt; 200.000 sel/mL</span>
            </div>
            <div class="form-group">
              <label>Hasil Produksi Susu / <em>Milk_Yield</em> <span class="param-unit">(L/hari)</span></label>
              <input type="number" id="milk-yield" class="form-control" step="0.1" value="20.0" min="0" />
              <span class="input-hint">Rata-rata: 15–30 L/hari</span>
            </div>
          </div>

          <div class="form-group mt-3">
            <label>Penggumpalan Susu / <em>Clotting</em> <span class="param-unit">(0 = Tidak, 1 = Ya)</span></label>
            <div class="toggle-group" style="max-width:220px">
              <button type="button" class="toggle-btn active" id="clot-tidak" onclick="setClotting(false)">0 — Tidak</button>
              <button type="button" class="toggle-btn" id="clot-ya" onclick="setClotting(true)">1 — Ya</button>
            </div>
            <span class="input-hint">Penggumpalan abnormal pada susu saat diperah</span>
          </div>

          <!-- Catatan -->
          <div class="form-group mt-3">
            <div class="section-label"><img src="static/img/pengaturan.png" alt="" style="width:14px;height:14px;object-fit:contain;filter:none;"> Catatan Tambahan</div>
            <textarea id="exam-notes" class="form-control" placeholder="Tambahkan catatan observasi..."></textarea>
          </div>
        </div>

        <!-- Footer actions -->
        <div style="display:flex;justify-content:flex-end;gap:10px;">
          <button type="button" class="btn btn-ghost" onclick="navigateTo('dashboard')">Batal</button>
          <button type="button" id="submit-exam-btn" class="btn btn-success btn-lg" onclick="submitExam()">
            💾 Simpan &amp; Deteksi Otomatis →
          </button>
        </div>
      </div>

      <!-- Right: Cow detail card -->
      <div>
        <div class="card card-body" id="selected-cow-card" style="text-align:center;">
          <div style="width:60px;height:60px;background:var(--pale-sky);border-radius:50%;display:flex;align-items:center;justify-content:center;margin:0 auto 12px;overflow:hidden;">
            <img src="static/img/sapi.png" alt="Sapi" style="width:40px;height:40px;object-fit:contain;" />
          </div>
          <div style="font-size:1rem;font-weight:800;color:var(--text-main)" id="cow-card-code">SP-001</div>
          <div style="font-size:0.8rem;color:var(--text-muted);margin-bottom:8px" id="cow-card-breed">Betina Fries Holland</div>
          <span class="badge badge-green" id="cow-card-status">Produktif</span>
          <div class="divider"></div>
          <div style="text-align:left;font-size:0.82rem;">
            <div style="display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid var(--border);">
              <span class="text-muted">Pemeriksaan terakhir:</span>
              <span class="font-bold" id="cow-card-last">-</span>
            </div>
            <div style="padding:8px 0 4px;font-weight:600;color:var(--text-muted);">SCC history</div>
            <div class="scc-mini-chart" id="scc-mini-chart">
              ${[30,40,55,65,75,80,100].map((h, i) => {
                const colors = ["#86efac","#86efac","#fde68a","#fde68a","#fca5a5","#f87171","#dc2626"];
                return `<div class="scc-bar" style="height:${h}%;background:${colors[i]};"></div>`;
              }).join("")}
            </div>
          </div>
        </div>
      </div>
    </div>
  `;

  window._clotting = false;
  function setClotting(val) {
    window._clotting = val;
    document.getElementById("clot-tidak").classList.toggle("active", !val);
    document.getElementById("clot-ya").classList.toggle("active", val);
  }
  window.setClotting = setClotting;

  // Live validation hints
  document.getElementById("ph-susu").addEventListener("input", function() {
    const v = parseFloat(this.value);
    const hint = document.getElementById("ph-hint");
    hint.style.display = (v < 6.4 || v > 6.8) ? "" : "none";
    hint.textContent = v < 6.4 ? "⚠ Di bawah normal (6.4–6.8)" : "⚠ Di atas normal (6.4–6.8)";
  });
  document.getElementById("sel-somatik").addEventListener("input", function() {
    const v = parseInt(this.value);
    const hint = document.getElementById("scc-hint");
    hint.style.display = v > 200 ? "" : "none";
  });

  // Update cow card on select
  const cowSel = document.getElementById("exam-cow");
  function updateCowCard() {
    const cow = state.cows.find(c => c.id === Number(cowSel.value));
    if (!cow) return;
    document.getElementById("cow-card-code").textContent  = cow.cow_code;
    document.getElementById("cow-card-breed").textContent = cow.breed;
    document.getElementById("cow-card-last").textContent  = fmtDate(cow.last_checked);
    const statusEl = document.getElementById("cow-card-status");
    statusEl.textContent = cow.current_status;
    statusEl.className   = "badge " + statusBadgeClass(cow.current_status);
  }
  cowSel.addEventListener("change", updateCowCard);
  updateCowCard();
}

async function submitExam() {
  const btn = document.getElementById("submit-exam-btn");
  btn.disabled = true;
  btn.textContent = "⏳ Menganalisis...";

  const payload = {
    cow_id:                Number(document.getElementById("exam-cow").value),
    exam_date:             document.getElementById("exam-date").value,
    symptoms:              [],
    notes:                 document.getElementById("exam-notes").value,
    auto_milk_params:      false,
    ph_susu:               Number(document.getElementById("ph-susu").value),
    suhu_susu:             Number(document.getElementById("suhu-susu").value),
    konduktivitas_listrik: Number(document.getElementById("konduktivitas").value),
    sel_somatik:           Number(document.getElementById("sel-somatik").value),
    milk_yield:            Number(document.getElementById("milk-yield").value),
    clotting:              window._clotting ? 1 : 0,
    day:                   Number(document.getElementById("day-laktasi").value),
  };

  try {
    const res = await api("/api/examinations", { method: "POST", body: JSON.stringify(payload) });
    await refreshAllData();
    showToast("Pemeriksaan berhasil disimpan & dianalisis!", "success");
    showMastitisResultView(res.examination, res.ai_result);
  } catch (err) {
    showToast(err.message, "error");
    btn.disabled = false;
    btn.innerHTML = "💾 Simpan &amp; Deteksi Otomatis →";
  }
}

// =====================================================================
// VIEW: HASIL DETEKSI MASTITIS
// =====================================================================
function showMastitisResultView(exam, ai) {
  const isPositif = ai.prediction === 1;
  const container = document.getElementById("view-container");

  // Update breadcrumb & title
  document.getElementById("page-title").textContent = "Hasil Deteksi Mastitis";
  document.getElementById("page-breadcrumb").textContent = `${exam.cow_code} - ${exam.cow_name}`;
  state.currentView = "rekomendasi";
  document.querySelectorAll(".nav-item").forEach(el =>
    el.classList.toggle("active", el.dataset.view === "rekomendasi")
  );

  const confPct = ai.confidence_score;
  const maskRight = Math.max(0, 100 - confPct);

  // SCC chart bars
  const sccHistory = [120, 150, 220, 310, 420, 510, exam.sel_somatik || 580];
  const maxScc = Math.max(...sccHistory);
  const barColors = sccHistory.map(v => v > 300000 ? "#dc2626" : v > 200000 ? "#f97316" : "#16a34a");

  const feats = [
    { label: "SCC",          pct: 42, color: "#004C8C" },
    { label: "pH",           pct: 28, color: "#004C8C" },
    { label: "Suhu",         pct: 18, color: "#61B1F2" },
    { label: "Konduktivitas",pct: 12, color: "#61B1F2" },
  ];

  container.innerHTML = `
    <!-- Info chip -->
    <div style="display:inline-flex;align-items:center;gap:8px;background:#fff;border:1px solid var(--border);border-radius:999px;padding:7px 16px;font-size:0.82rem;font-weight:600;margin-bottom:18px;box-shadow:var(--shadow-sm);">
      <img src="static/img/sapi.png" alt="" style="width:18px;height:18px;object-fit:contain;vertical-align:middle;margin-right:4px;"> <span>${exam.cow_code}</span>
      <span style="color:var(--text-muted)">|</span>
      <span>${exam.cow_name}</span>
      <span style="color:var(--text-muted)">|</span>
      <span>${fmtDate(exam.exam_date)}</span>
    </div>

    <div class="result-layout">

      <!-- Main result card -->
      <div class="card card-body">

        <!-- Badge result -->
        <div class="mastitis-badge-wrap">
          <div class="mastitis-icon-ring ${isPositif ? "positive" : "negative"}">
            ${isPositif
              ? `<img src="static/img/mastitis.png" alt="Mastitis" style="width:48px;height:48px;object-fit:contain;">`
              : `<img src="static/img/sapi.png" alt="Sehat" style="width:48px;height:48px;object-fit:contain;">`
            }
          </div>
          <div class="mastitis-result-label ${isPositif ? "positive" : "negative"}">
            ${isPositif ? "POSITIF MASTITIS" : "NON-MASTITIS"}
          </div>
          <div class="confidence-row">
            Tingkat Kepercayaan: <span class="confidence-val">${confPct}%</span>
          </div>
          <div style="max-width:360px;margin:0 auto;">
            <div class="conf-bar-track" style="--mask:${maskRight}%">
              <div style="position:absolute;top:0;right:0;bottom:0;width:${maskRight}%;background:rgba(240,247,255,0.65);border-radius:999px;"></div>
            </div>
          </div>
        </div>

        <!-- Metric chips -->
        <div class="metric-chips">
          <div class="metric-chip">
            <div class="metric-chip-label">Suhu Susu</div>
            <div class="metric-chip-val">${exam.suhu_susu}<span style="font-size:0.75rem;font-weight:500">°C</span></div>
          </div>
          <div class="metric-chip">
            <div class="metric-chip-label ${exam.ph_susu < 6.6 || exam.ph_susu > 6.8 ? "flag-warn" : ""}">
              pH Susu ${exam.ph_susu < 6.6 || exam.ph_susu > 6.8 ? "<span style='font-size:0.7rem;'>⚠ Abnormal</span>" : ""}
            </div>
            <div class="metric-chip-val">${exam.ph_susu}</div>
          </div>
          <div class="metric-chip">
            <div class="metric-chip-label">Konduktivitas</div>
            <div class="metric-chip-val">${exam.konduktivitas_listrik}<span style="font-size:0.7rem;font-weight:500"> mS/cm</span></div>
          </div>
          <div class="metric-chip">
            <div class="metric-chip-label ${exam.sel_somatik > 200000 ? "flag-warn" : ""}">
              SCC ${exam.sel_somatik > 200000 ? "<span class='badge badge-red' style='padding:1px 6px;font-size:0.65rem;'>Kritis</span>" : ""}
            </div>
            <div class="metric-chip-val" style="${exam.sel_somatik > 200000 ? "color:var(--red)" : ""}">${Number(exam.sel_somatik).toLocaleString("id-ID")}</div>
          </div>
          <div class="metric-chip">
            <div class="metric-chip-label">Hasil Susu</div>
            <div class="metric-chip-val">${exam.suhu_susu}<span style="font-size:0.7rem;font-weight:500"> L</span></div>
          </div>
          <div class="metric-chip">
            <div class="metric-chip-label">Penggumpalan</div>
            <div class="metric-chip-val">${exam.clotting ? "Ya" : "Tidak"}</div>
          </div>
        </div>

        <!-- Rekomendasi -->
        <div class="rec-box">
          <div class="rec-box-title"><img src="static/img/perawatan.png" alt="" style="width:18px;height:18px;object-fit:contain;"> Rekomendasi Tindakan</div>
          <ol class="rec-list">
            ${(ai.recommendation_steps || []).map((step, i) => `
              <li>
                <span class="rec-num">${i + 1}</span>
                <span>${step}</span>
              </li>`).join("")}
          </ol>
        </div>

        <div style="margin-top:12px;font-size:0.76rem;color:var(--text-muted);background:var(--surface-soft);padding:10px 13px;border-radius:var(--radius-sm);border:1px solid var(--border);">
          ℹ️ ${ai.disclaimer}
        </div>
      </div>

      <!-- Right side -->
      <div style="display:flex;flex-direction:column;gap:16px;">

        <!-- SCC Chart -->
        <div class="card card-body">
          <div class="card-title">Riwayat SCC</div>
          <div class="text-xs text-muted mb-2" style="margin-bottom:8px;">7 Pemeriksaan Terakhir</div>
          <div class="bar-chart-wrap">
            ${sccHistory.map((v, i) => {
              const h = Math.round((v / maxScc) * 100);
              return `<div class="bar-col" style="height:${h}%;background:${barColors[i]};">
                <span class="bar-col-label">${i + 1}</span>
              </div>`;
            }).join("")}
          </div>
          <div style="margin-top:20px;font-size:0.75rem;color:var(--text-muted);">SCC terakhir: <strong style="color:${exam.sel_somatik > 200000 ? "var(--red)" : "var(--green)"}">${Number(exam.sel_somatik).toLocaleString("id-ID")}</strong></div>
        </div>

        <!-- AI Feature Importance -->
        <div class="card card-body">
          <div class="card-title">Analisis AI</div>
          <div class="text-xs text-muted" style="margin-bottom:12px;">Feature Importance</div>
          ${feats.map(f => `
            <div class="feat-row">
              <div class="feat-label-row">
                <span>${f.label}</span>
                <span class="font-bold">${f.pct}%</span>
              </div>
              <div class="feat-bar-track">
                <div class="feat-bar-fill" style="width:${f.pct}%;background:${f.color};"></div>
              </div>
            </div>`).join("")}
        </div>

        <!-- Quick actions -->
        <div class="card card-body">
          <div class="card-title mb-3" style="margin-bottom:12px;">Tindakan Cepat</div>
          <div class="quick-action-stack">
            <button class="btn btn-ghost btn-block" onclick="window.print()"><img src="static/img/pengaturan.png" alt="" style="width:16px;height:16px;object-fit:contain;vertical-align:middle;margin-right:4px;"> Cetak Laporan</button>
            <button class="btn btn-primary btn-block" onclick="showToast('Laporan dikirim ke dokter!','success')"><img src="static/img/ai-assistant.png" alt="" style="width:16px;height:16px;object-fit:contain;vertical-align:middle;margin-right:4px;"> Kirim ke Dokter</button>
            <button class="btn btn-success btn-block" onclick="navigateTo('pemeriksaan')"><img src="static/img/pemeriksaan.png" alt="" style="width:16px;height:16px;object-fit:contain;vertical-align:middle;margin-right:4px;"> Periksa Ulang</button>
          </div>
        </div>
      </div>
    </div>
  `;
}

// =====================================================================
// VIEW: DAFTAR PEMERIKSAAN / RIWAYAT / PERAWATAN
// =====================================================================
function renderExaminationsListView(onlyTreatment) {
  const container = document.getElementById("view-container");
  const isOwner = state.user.role === "owner";
  const q = state.searchQuery.toLowerCase();

  let list = [...state.examinations];
  if (onlyTreatment) {
    list = list.filter(e => e.ai_status === "Disetujui" || e.ai_status === "Selesai");
  } else if (state.aiFilterStatus) {
    list = list.filter(e => e.ai_status === state.aiFilterStatus);
  }
  if (q) {
    list = list.filter(e =>
      `${e.cow_code} ${e.cow_name} ${e.symptoms_summary} ${e.recommendation_summary}`.toLowerCase().includes(q)
    );
  }

  const filters = onlyTreatment
    ? ["", "Disetujui", "Selesai"]
    : ["", "Menunggu", "Disetujui", "Selesai", "Ditolak"];

  container.innerHTML = `
    <div class="filter-bar">
      ${filters.map(st => `
        <button class="filter-pill ${state.aiFilterStatus === st ? "active" : ""}" onclick="setAiFilter('${st}')">
          ${st === "" ? "Semua" : st}
        </button>`).join("")}
      <div style="flex:1;"></div>
      <div style="position:relative;display:flex;align-items:center;">
        <span style="position:absolute;left:10px;opacity:0.4;font-size:0.85rem;">🔍</span>
        <input type="text" placeholder="Cari sapi..." class="form-control" style="padding-left:32px;width:200px;"
          value="${state.searchQuery}" oninput="state.searchQuery=this.value;renderCurrentView();" />
      </div>
    </div>

    <div class="card">
      <div class="table-container">
        <table>
          <thead>
            <tr>
              <th>ID Sapi</th>
              <th>Nama Sapi</th>
              <th>Gejala</th>
              <th>Hasil AI</th>
              <th>Kepercayaan</th>
              <th>Rekomendasi</th>
              <th>Tanggal</th>
              <th>Status</th>
              <th>Aksi</th>
            </tr>
          </thead>
          <tbody>
            ${list.length
              ? list.map(r => `
                  <tr>
                    <td><strong>${r.cow_code}</strong></td>
                    <td>${r.cow_name}</td>
                    <td style="max-width:140px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;" title="${r.symptoms_summary}">${r.symptoms_summary}</td>
                    <td>
                      <span class="badge ${r.ai_prediction === 1 ? "badge-red" : "badge-green"}">${r.ai_label}</span>
                    </td>
                    <td><strong>${r.confidence_score}%</strong></td>
                    <td style="max-width:160px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;" title="${r.recommendation_summary}">${r.recommendation_summary}</td>
                    <td>${fmtDate(r.exam_date)}</td>
                    <td><span class="badge ${statusBadgeClass(r.ai_status)}">${r.ai_status}</span></td>
                    <td>
                      <div style="display:flex;gap:5px;flex-wrap:wrap;">
                        <button class="btn btn-secondary btn-sm" onclick="openExamDetail(${r.id})">Detail</button>

          ${isOwner ? `
            <button class="btn btn-secondary btn-sm"
              onclick="archiveExam(${r.id})">
              Arsipkan
            </button>
          ` : ""}
                                </div>
                              </td>
                            </tr>`).join("")
                        : `<tr><td colspan="9" style="text-align:center;padding:28px;color:var(--text-muted);">Tidak ada data yang sesuai filter.</td></tr>`
                      }
                    </tbody>
                  </table>
                </div>
              </div>
            `;
          }

async function renderArchiveView() {
  const container = document.getElementById("view-container");

  container.innerHTML = `
    <div class="card">
      <div class="card-title">Arsip Deteksi dan Perawatan</div>
      <p class="text-muted">
        Data yang diarsipkan tidak dihapus dan dapat dipulihkan kembali.
      </p>
      <div id="archive-list" style="padding:16px;text-align:center;">
        Memuat data arsip...
      </div>
    </div>
  `;

  try {
    const data = await api("/api/examinations/archived");
    const list = data.examinations || [];
    const target = document.getElementById("archive-list");

    if (!target) return;

    if (!list.length) {
      target.innerHTML = "Belum ada data yang diarsipkan.";
      return;
    }

    target.innerHTML = `
      <div class="table-container">
        <table>
          <thead>
            <tr>
              <th>ID Sapi</th>
              <th>Nama Sapi</th>
              <th>Hasil AI</th>
              <th>Status</th>
              <th>Tanggal Arsip</th>
              <th>Aksi</th>
            </tr>
          </thead>
          <tbody>
            ${list.map(item => `
              <tr>
                <td>${item.cow_code}</td>
                <td>${item.cow_name}</td>
                <td>${item.ai_label}</td>
                <td>${item.ai_status}</td>
                <td>${item.archived_at || "-"}</td>
                <td>
                  <button class="btn btn-secondary btn-sm"
                    onclick="openExamDetail(${item.id})">
                    Detail
                  </button>
                  <button class="btn btn-primary btn-sm"
                    onclick="restoreArchivedExam(${item.id})">
                    Pulihkan
                  </button>
                </td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      </div>
    `;
  } catch (err) {
    showToast(err.message, "error");
  }
}

async function restoreArchivedExam(examId) {
  if (!confirm("Pulihkan data ini ke daftar aktif?")) return;

  try {
    await api(`/api/examinations/${examId}/restore`, {
      method: "PATCH"
    });

    await refreshAllData();
    renderArchiveView();
    showToast("Data berhasil dipulihkan.", "success");
  } catch (err) {
    showToast(err.message, "error");
  }
}

async function archiveExam(examId) {
  if (!confirm("Arsipkan data pemeriksaan ini?")) return;

  try {
    await api(`/api/examinations/${examId}/archive`, {
      method: "PATCH"
    });

    await refreshAllData();
    renderCurrentView();
    showToast("Data berhasil diarsipkan.", "success");
  } catch (err) {
    showToast(err.message, "error");
  }
}

function setAiFilter(st) {
  state.aiFilterStatus = st;
  renderCurrentView();
}

function openExamDetail(examId) {
  const ex = state.examinations.find(e => e.id === examId);
  if (!ex) return;
  const isOwner = state.user.role === "owner";
  const stepsHtml = (ex.recommendation_steps || [])
    .map((s, i) => `<li style="margin-bottom:5px;"><strong>${i+1}.</strong> ${s}</li>`).join("");

  const footer = [];
  if (isOwner && ex.ai_status === "Menunggu") {
    footer.push(`<button class="btn btn-danger" onclick="promptRejectExam(${ex.id})">Tolak</button>`);
    footer.push(`<button class="btn btn-success" onclick="updateExamStatus(${ex.id},'Disetujui',true)">Setujui Perawatan</button>`);
  } else if (isOwner && ex.ai_status === "Disetujui") {
    footer.push(`<button class="btn btn-primary" onclick="updateExamStatus(${ex.id},'Selesai',true)">Tandai Selesai</button>`);
  }
  footer.push(`<button class="btn btn-ghost" onclick="closeModal()">Tutup</button>`);

  openModal(
    `Detail Pemeriksaan — ${ex.cow_code} (${ex.cow_name})`,
    `
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px 20px;margin-bottom:14px;font-size:0.85rem;">
        <div><span class="text-muted">Diperiksa Oleh</span><div class="font-bold">${ex.examined_by}</div></div>
        <div><span class="text-muted">Tanggal</span><div class="font-bold">${fmtDate(ex.exam_date)}</div></div>
        <div><span class="text-muted">pH Susu</span><div class="font-bold">${ex.ph_susu}</div></div>
        <div><span class="text-muted">SCC</span><div class="font-bold">${Number(ex.sel_somatik).toLocaleString("id-ID")}</div></div>
        <div><span class="text-muted">Suhu Susu</span><div class="font-bold">${ex.suhu_susu}°C</div></div>
        <div><span class="text-muted">Konduktivitas</span><div class="font-bold">${ex.konduktivitas_listrik} mS/cm</div></div>
        <div><span class="text-muted">Klasifikasi AI</span><div><span class="badge ${ex.ai_prediction===1?"badge-red":"badge-green"}">${ex.ai_label}</span></div></div>
        <div><span class="text-muted">Kepercayaan</span><div class="font-bold">${ex.confidence_score}%</div></div>
        <div><span class="text-muted">Kategori</span><div class="font-bold">${ex.severity}</div></div>
        <div><span class="text-muted">Status</span><div><span class="badge ${statusBadgeClass(ex.ai_status)}">${ex.ai_status}</span></div></div>
      </div>
      ${ex.notes ? `<div style="background:var(--surface-soft);padding:10px;border-radius:var(--radius-sm);margin-bottom:12px;font-size:0.84rem;border:1px solid var(--border)"><strong>Catatan:</strong> ${ex.notes}</div>` : ""}
      ${ex.rejection_reason ? `<div style="background:var(--red-bg);color:var(--red-text);padding:10px;border-radius:var(--radius-sm);margin-bottom:12px;font-size:0.84rem;"><strong>Alasan Penolakan:</strong> ${ex.rejection_reason}</div>` : ""}
      <div class="card-title" style="margin-bottom:8px;">Langkah Perawatan</div>
      <ul style="list-style:none;font-size:0.85rem;">${stepsHtml}</ul>
    `,
    footer.join("")
  );
}

async function updateExamStatus(examId, aiStatus, shouldClose = false) {
  try {
    await api(`/api/examinations/${examId}/status`, {
      method: "PATCH",
      body: JSON.stringify({ ai_status: aiStatus }),
    });
    if (shouldClose) closeModal();
    await refreshAllData();
    renderCurrentView();
    showToast(`Status diperbarui: ${aiStatus}`, "success");
  } catch (err) { showToast(err.message, "error"); }
}

function promptRejectExam(examId) {
  openModal(
    "Tolak Rekomendasi AI",
    `<div class="form-group">
      <label>Alasan Penolakan *</label>
      <textarea id="reject-reason" class="form-control" rows="3" placeholder="Contoh: Gejala mengarah ke gangguan pencernaan ringan..."></textarea>
    </div>`,
    `<button class="btn btn-ghost" onclick="closeModal()">Batal</button>
     <button class="btn btn-danger" onclick="confirmRejectExam(${examId})">Konfirmasi Tolak</button>`
  );
}

async function confirmRejectExam(examId) {
  const reason = document.getElementById("reject-reason").value.trim();
  if (!reason) { showToast("Isi alasan penolakan.", "error"); return; }
  try {
    await api(`/api/examinations/${examId}/status`, {
      method: "PATCH",
      body: JSON.stringify({ ai_status: "Ditolak", rejection_reason: reason }),
    });
    closeModal();
    await refreshAllData();
    renderCurrentView();
    showToast("Rekomendasi ditolak.");
  } catch (err) { showToast(err.message, "error"); }
}

// =====================================================================
// VIEW: DATA SAPI
// =====================================================================
function renderCowsView() {
  const container = document.getElementById("view-container");
  const isOwner = state.user.role === "owner";
  const q = state.searchQuery.toLowerCase();
  const cows = state.cows.filter(c =>
    !q || `${c.cow_code} ${c.name} ${c.breed} ${c.owner_name}`.toLowerCase().includes(q)
  );

  container.innerHTML = `
    <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:14px;flex-wrap:wrap;gap:10px;">
      <div style="font-size:0.9rem;color:var(--text-muted);">Menampilkan <strong>${cows.length}</strong> sapi perah</div>
      <div style="display:flex;gap:10px;align-items:center;">
        <div style="position:relative;display:flex;align-items:center;">
          <span style="position:absolute;left:10px;opacity:0.4;">🔍</span>
          <input type="text" placeholder="Cari sapi..." class="form-control" style="padding-left:32px;width:200px;"
            value="${state.searchQuery}" oninput="state.searchQuery=this.value;renderCurrentView();" />
        </div>
        ${["owner", "pegawai"].includes(state.user.role) ? `<button class="btn btn-primary" onclick="openCowFormModal()">+ Tambah Sapi</button>` : ""}
      </div>
    </div>

    <div class="card">
      <div class="table-container">
        <table>
          <thead>
            <tr>
              <th>ID Sapi</th>
              <th>Nama</th>
              <th>Ras</th>
              <th>Tanggal Lahir</th>
              <th>Produksi (L/hari)</th>
              <th>Status</th>
              <th>Aksi</th>
            </tr>
          </thead>
          <tbody>
            ${cows.map(c => `
              <tr>
                <td><strong>${c.cow_code}</strong></td>
                <td>${c.name}</td>
                <td>${c.breed}</td>
                <td>${c.birth_date}</td>
                <td>${c.milk_yield_liters} L</td>
                <td>${fmtDate(c.last_checked)}</td>
                <td><span class="badge ${statusBadgeClass(c.current_status)}">${c.current_status}</span></td>
                <td>
                  <div style="display:flex;gap:5px;flex-wrap:wrap;">
                    <button class="btn btn-primary btn-sm" onclick="navigateTo('pemeriksaan',{cowId:${c.id}})">Periksa</button>
                    ${isOwner ? `<button class="btn btn-secondary btn-sm" onclick="openCowFormModal(${c.id})">Edit</button>` : ""}
                    ${isOwner ? `<button class="btn btn-danger btn-sm" onclick="deleteCow(${c.id},'${c.name}')">Hapus</button>` : ""}
                  </div>
                </td>
              </tr>`).join("")}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

function openCowFormModal(cowId = null) {
  const cow = cowId ? state.cows.find(c => c.id === cowId) : null;
  openModal(
    cow ? `Edit Data Sapi — ${cow.cow_code}` : "Tambah Sapi Baru",
    `
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
        <div class="form-group">
          <label>ID Sapi *</label>
          <input type="text" id="f-code"  class="form-control" value="${cow ? cow.cow_code : ""}" placeholder="A009" ${cow ? "readonly style='background:#f8fafc'" : ""} />
        </div>
        <div class="form-group">
          <label>Nama Sapi *</label>
          <input type="text" id="f-name"  class="form-control" value="${cow ? cow.name : ""}" placeholder="Bella" />
        </div>
        <div class="form-group">
          <label>Ras Sapi</label>
          <input type="text" id="f-breed" class="form-control" value="${cow ? cow.breed : "FH - Fries Holland"}" />
        </div>
        <div class="form-group">
          <label>Tanggal Lahir</label>
          <input type="text" id="f-birth" class="form-control" value="${cow ? cow.birth_date : ""}" placeholder="10 Mei 2022" />
        </div>
        <div class="form-group">
          <label>Produksi Susu (L/hari)</label>
          <input type="number" step="0.1" id="f-yield" class="form-control" value="${cow ? cow.milk_yield_liters : 21.5}" />
        </div>
      </div>`,
    `<button class="btn btn-ghost" onclick="closeModal()">Batal</button>
     <button class="btn btn-primary" onclick="saveCow(${cowId || "null"})">Simpan Data</button>`
  );
}

async function saveCow(cowId) {
  const payload = {
    cow_code:         document.getElementById("f-code").value,
    name:             document.getElementById("f-name").value,
    breed:            document.getElementById("f-breed").value,
    birth_date:       document.getElementById("f-birth").value,
    milk_yield_liters: Number(document.getElementById("f-yield").value),
  };
  try {
    if (cowId) {
      await api(`/api/cows/${cowId}`, { method: "PUT", body: JSON.stringify(payload) });
      showToast("Data sapi diperbarui.", "success");
    } else {
      await api("/api/cows", { method: "POST", body: JSON.stringify(payload) });
      showToast("Sapi baru ditambahkan.", "success");
    }
    closeModal();
    await refreshAllData();
    renderCurrentView();
  } catch (err) { showToast(err.message, "error"); }
}

async function deleteCow(cowId, name) {
  if (!confirm(`Hapus data sapi ${name}? Semua riwayat pemeriksaan akan ikut terhapus.`)) return;
  try {
    await api(`/api/cows/${cowId}`, { method: "DELETE" });
    await refreshAllData();
    renderCurrentView();
    showToast(`Data sapi ${name} dihapus.`);
  } catch (err) { showToast(err.message, "error"); }
}

// =====================================================================
// VIEW: KELOLA AKUN (Owner)
// =====================================================================
function renderUsersView() {
  const container = document.getElementById("view-container");
  container.innerHTML = `
    <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:14px;flex-wrap:wrap;gap:10px;">
      <div style="font-size:0.9rem;color:var(--text-muted);">${state.users.length} akun terdaftar</div>
      <button class="btn btn-primary" onclick="openUserFormModal()">+ Tambah Akun Pegawai</button>
    </div>
    <div class="card">
      <div class="table-container">
        <table>
          <thead>
            <tr>
              <th>Nama</th><th>Email</th><th>Peran</th><th>No. Telepon</th><th>Peternakan</th><th>Aksi</th>
            </tr>
          </thead>
          <tbody>
            ${state.users.map(u => `
              <tr>
                <td><strong>${u.name}</strong></td>
                <td>${u.email}</td>
                <td><span class="badge ${u.role === "owner" ? "badge-blue" : "badge-green"}">${u.role_label}</span></td>
                <td>${u.phone || "-"}</td>
                <td>${u.farm_name}</td>
                <td><button class="btn btn-secondary btn-sm" onclick="openUserFormModal(${u.id})">Edit</button></td>
              </tr>`).join("")}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

function openUserFormModal(userId = null) {
  const u = userId ? state.users.find(x => x.id === userId) : null;
  openModal(
    u ? `Edit Akun — ${u.name}` : "Tambah Akun Baru",
    `
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
        <div class="form-group" style="grid-column:1/-1">
          <label>Nama Lengkap *</label>
          <input type="text" id="u-name" class="form-control" value="${u ? u.name : ""}" />
        </div>
        ${!u ? `
          <div class="form-group" style="grid-column:1/-1">
            <label>Alamat Email *</label>
            <input type="email" id="u-email" class="form-control" placeholder="pegawai@dairyconnect.id" />
          </div>
          <div class="form-group" style="grid-column:1/-1">
            <label>Kata Sandi Awal *</label>
            <input type="password" id="u-pass" class="form-control" value="pegawai123" />
          </div>` : ""}
        <div class="form-group">
          <label>Peran</label>
          <select id="u-role" class="form-control">
          <option value="owner" ${u && u.role==="owner" ? "selected" : ""}>Owner</option>
          <option value="pegawai" ${!u || u.role==="pegawai" ? "selected" : ""}>Peternak</option>
          <option value="perawat" ${u && u.role==="perawat" ? "selected" : ""}>Perawat</option>
        </select>
        </div>
        <div class="form-group">
          <label>No. Telepon</label>
          <input type="text" id="u-phone" class="form-control" value="${u ? u.phone : ""}" />
        </div>
      </div>`,
    `<button class="btn btn-ghost" onclick="closeModal()">Batal</button>
     <button class="btn btn-primary" onclick="saveUser(${userId || "null"})">Simpan</button>`
  );
}

async function saveUser(userId) {
  const payload = {
    name:  document.getElementById("u-name").value,
    role:  document.getElementById("u-role").value,
    phone: document.getElementById("u-phone").value,
  };
  if (!userId) {
    payload.email    = document.getElementById("u-email").value;
    payload.password = document.getElementById("u-pass").value;
  }
  try {
    if (userId) {
      await api(`/api/users/${userId}`, { method: "PUT", body: JSON.stringify(payload) });
      showToast("Akun diperbarui.", "success");
    } else {
      await api("/api/users", { method: "POST", body: JSON.stringify(payload) });
      showToast("Akun baru dibuat.", "success");
    }
    closeModal();
    await refreshAllData();
    renderCurrentView();
  } catch (err) { showToast(err.message, "error"); }
}

// =====================================================================
// VIEW: PROFIL / PENGATURAN
// =====================================================================
function renderProfileView() {
  const container = document.getElementById("view-container");
  const u = state.user;

  const initials = u.name.split(" ").map(p => p[0]).slice(0, 2).join("").toUpperCase();

  container.innerHTML = `
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:18px;align-items:start;max-width:800px;">
      <div class="card card-body">
        <div style="display:flex;align-items:center;gap:14px;margin-bottom:20px;">
          <div class="profile-avatar-lg">${initials}</div>
          <div>
            <div style="font-size:1.1rem;font-weight:800;">${u.name}</div>
            <div class="text-muted text-sm">${u.email}</div>
            <span class="badge ${u.role === "owner" ? "badge-blue" : "badge-green"}" style="margin-top:4px;">${u.role_label}</span>
          </div>
        </div>

        <form id="profile-form">
          <div class="form-group mb-3">
            <label>Nama Lengkap</label>
            <input type="text" id="p-name" class="form-control" value="${u.name}" required />
          </div>
          <div class="form-group mb-3">
            <label>Email</label>
            <input type="email" class="form-control" value="${u.email}" readonly style="background:#f8fafc;" />
          </div>
          <div class="form-group mb-3">
            <label>No. Telepon</label>
            <input type="text" id="p-phone" class="form-control" value="${u.phone || ""}" />
          </div>
          <div class="form-group mb-3">
            <label>Nama Peternakan</label>
            <input type="text" id="p-farm" class="form-control" value="${u.farm_name || ""}" />
          </div>
          <button type="submit" class="btn btn-primary">Simpan Perubahan</button>
        </form>
      </div>

      <div class="card card-body">
        <div class="card-title mb-3" style="margin-bottom:14px;">Informasi Sistem</div>
        <div class="divider" style="margin:0 0 14px;"></div>
        <div style="font-size:0.85rem;display:flex;flex-direction:column;gap:10px;">
          <div style="display:flex;justify-content:space-between;">
            <span class="text-muted">Model AI</span>
            <strong>Random Forest v2.4</strong>
          </div>
          <div style="display:flex;justify-content:space-between;">
            <span class="text-muted">Akurasi Model</span>
            <strong class="text-green">${state.dashboard && state.dashboard.model_metrics ? state.dashboard.model_metrics.accuracy : 95.2}%</strong>
          </div>
          <div style="display:flex;justify-content:space-between;">
            <span class="text-muted">Total Sapi</span>
            <strong>${state.cows.length}</strong>
          </div>
          <div style="display:flex;justify-content:space-between;">
            <span class="text-muted">Total Pemeriksaan</span>
            <strong>${state.examinations.length}</strong>
          </div>
          <div style="display:flex;justify-content:space-between;">
            <span class="text-muted">Positif Mastitis</span>
            <strong class="text-red">${state.examinations.filter(e => e.ai_prediction===1).length}</strong>
          </div>
        </div>
      </div>
    </div>
  `;

  document.getElementById("profile-form").addEventListener("submit", async e => {
    e.preventDefault();
    try {
      const res = await api(`/api/users/${u.id}`, {
        method: "PUT",
        body: JSON.stringify({
          name:      document.getElementById("p-name").value,
          phone:     document.getElementById("p-phone").value,
          farm_name: document.getElementById("p-farm").value,
        }),
      });
      state.user = res.user;
      document.getElementById("sidebar-user-name").textContent = state.user.name;
      showToast("Profil diperbarui.", "success");
    } catch (err) { showToast(err.message, "error"); }
  });
}

// =====================================================================
// EVENT LISTENERS
// =====================================================================
document.addEventListener("DOMContentLoaded", () => {
  initApp();

  // Toggle password visibility
  document.getElementById("toggle-pw").addEventListener("click", () => {
    const pw = document.getElementById("login-password");
    pw.type = pw.type === "password" ? "text" : "password";
  });

  // Login form submit
  document.getElementById("login-form").addEventListener("submit", async e => {
    e.preventDefault();
    const errEl = document.getElementById("login-error");
    errEl.classList.add("hidden");
    try {
      const res = await api("/api/login", {
        method: "POST",
        body: JSON.stringify({
          email:    document.getElementById("login-email").value,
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

  // Demo account cards — klik untuk auto-fill email & password
  document.getElementById("demo-owner").addEventListener("click", () => {
    document.getElementById("login-email").value    = "owner@dairyconnect.id";
    document.getElementById("login-password").value = "owner123";
    document.getElementById("login-email").focus();
  });

  document.getElementById("demo-pegawai").addEventListener("click", () => {
    document.getElementById("login-email").value    = "peternak@dairyconnect.id";
    document.getElementById("login-password").value = "pegawai123";
    document.getElementById("login-email").focus();
  });

  document.getElementById("demo-perawat").addEventListener("click", () => {
    document.getElementById("login-email").value = "perawat@dairyconnect.id";
    document.getElementById("login-password").value = "perawat123";
    document.getElementById("login-email").focus();
  });
  // Logout
  document.getElementById("logout-btn").addEventListener("click", async () => {
    try { await api("/api/logout", { method: "POST" }); } catch (_) {}
    state.user = null;
    showLogin();
  });

  // Notification button (cosmetic)
  document.getElementById("notif-btn").addEventListener("click", () => {
    openModal(
      "Notifikasi",
      `<div class="alert-item"><div class="alert-dot red"></div><div><div class="font-bold text-sm">SP-001 terdeteksi positif Mastitis (SCC 580.000)</div><div class="alert-time">10 menit lalu</div></div></div>
       <div class="alert-item"><div class="alert-dot amber"></div><div><div class="font-bold text-sm">SP-003 kadar SCC tinggi 720.000</div><div class="alert-time">2 jam lalu</div></div></div>
       <div class="alert-item"><div class="alert-dot amber"></div><div><div class="font-bold text-sm">SP-005 pH susu menurun ke 6.5 (Waspada)</div><div class="alert-time">4 jam lalu</div></div></div>`,
      `<button class="btn btn-ghost" onclick="closeModal()">Tutup</button>`
    );
    document.getElementById("notif-count").style.display = "none";
  });

  // Modal close
  document.getElementById("modal-close-btn").addEventListener("click", closeModal);
  document.getElementById("modal-overlay").addEventListener("click", e => {
    if (e.target.id === "modal-overlay") closeModal();
  });
});
