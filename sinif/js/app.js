// Parlak Sınıf — öğretmen ve veli uygulaması
import { CONFIG } from "./config.js";

const LIVE = !!(CONFIG.SUPABASE_URL && CONFIG.SUPABASE_ANON_KEY);
const { api } = await import(LIVE ? "./api-supabase.js" : "./api-local.js");

// ---------------- yardımcılar ----------------
const $app = document.getElementById("app");
function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === "class") el.className = v;
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k === "html") el.innerHTML = v;
    else if (k === "style" && typeof v === "object") Object.assign(el.style, v);
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const c of kids.flat(Infinity)) {
    if (c == null || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}
const fmtDate = (iso) => new Date(iso).toLocaleDateString("tr-TR", { day: "numeric", month: "long" });
const fmtDateTime = (iso) => new Date(iso).toLocaleString("tr-TR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const sign = (n) => (n > 0 ? "+" + n : String(n));
function ago(iso) {
  const s = (Date.now() - new Date(iso)) / 1000;
  if (s < 60) return "az önce";
  if (s < 3600) return Math.floor(s / 60) + " dk önce";
  if (s < 86400) return Math.floor(s / 3600) + " saat önce";
  if (s < 7 * 86400) return Math.floor(s / 86400) + " gün önce";
  return fmtDate(iso);
}
const PALETTE = ["#FF7A45", "#3BA3FF", "#22B573", "#A066FF", "#FFB020", "#F0565B", "#14B8A6", "#E66BB4"];
function colorFor(name) { let x = 0; for (const ch of name) x = (x * 31 + ch.charCodeAt(0)) >>> 0; return PALETTE[x % PALETTE.length]; }
function initials(name) { return name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0].toLocaleUpperCase("tr")).join(""); }
function avatar(name, size = 44, url = null) {
  const st = { background: colorFor(name), width: size + "px", height: size + "px", fontSize: Math.round(size * 0.38) + "px" };
  if (url) return h("div", { class: "avatar photo", style: st }, h("img", { src: url, alt: name, loading: "lazy" }));
  return h("div", { class: "avatar", style: st }, initials(name));
}
const photoOf = (s) => (s && s.photo_path && !s.photo_pending && state.photos[s.photo_path]) || null;

function toast(msg, action) {
  const t = h("div", { class: "toast" }, h("span", {}, msg));
  if (action) t.append(h("button", { class: "toast-btn", onclick: () => { action.fn(); t.remove(); } }, action.label));
  document.body.append(t);
  setTimeout(() => t.classList.add("show"), 10);
  setTimeout(() => { t.classList.remove("show"); setTimeout(() => t.remove(), 300); }, action ? 7000 : 3200);
}
function errToast(e) { console.error(e); toast("⚠️ " + (e?.message || e)); }

function modal(title, body, { wide = false } = {}) {
  const close = () => { wrap.remove(); document.removeEventListener("keydown", onKey); };
  const onKey = (e) => { if (e.key === "Escape") close(); };
  const wrap = h("div", { class: "modal-wrap", onclick: (e) => { if (e.target === wrap) close(); } },
    h("div", { class: "modal" + (wide ? " wide" : "") },
      h("div", { class: "modal-head" }, h("h2", {}, title), h("button", { class: "icon-btn", "aria-label": "Kapat", onclick: () => close() }, "✕")),
      h("div", { class: "modal-body" }, body)));
  document.body.append(wrap);
  document.addEventListener("keydown", onKey);
  return close;
}
function confirmBox(text, okLabel = "Evet, sil") {
  return new Promise((res) => {
    const close = modal("Emin misiniz?", h("div", {},
      h("p", {}, text),
      h("div", { class: "row end" },
        h("button", { class: "btn ghost", onclick: () => { close(); res(false); } }, "Vazgeç"),
        h("button", { class: "btn danger", onclick: () => { close(); res(true); } }, okLabel))));
  });
}
function promptBox(title, value = "") {
  return new Promise((res) => {
    const input = h("input", { value, maxlength: 60 });
    let done = false;
    const finish = (v) => { if (done) return; done = true; close(); res(v); };
    const close = modal(title, h("form", { class: "stack", onsubmit: (e) => { e.preventDefault(); finish(input.value); } },
      input,
      h("div", { class: "row end" },
        h("button", { class: "btn ghost", type: "button", onclick: () => finish(null) }, "Vazgeç"),
        h("button", { class: "btn primary", type: "submit" }, "Kaydet"))));
    setTimeout(() => input.focus(), 30);
  });
}
async function busy(btn, fn) {
  if (btn) { btn.disabled = true; btn.dataset.label = btn.textContent; btn.textContent = "Bekleyin…"; }
  try { return await fn(); } catch (e) { errToast(e); } finally { if (btn) { btn.disabled = false; btn.textContent = btn.dataset.label; } }
}
const startOfDay = (d = new Date()) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
function periodRange(p, custom) {
  const today = startOfDay();
  if (p === "gun") return [today, new Date()];
  if (p === "hafta") { const d = new Date(today); const wd = (d.getDay() + 6) % 7; d.setDate(d.getDate() - wd); return [d, new Date()]; }
  if (p === "ay") return [new Date(today.getFullYear(), today.getMonth(), 1), new Date()];
  const a = custom?.from ? new Date(custom.from) : new Date(today.getTime() - 30 * 864e5);
  const b = custom?.to ? new Date(new Date(custom.to).getTime() + 864e5 - 1) : new Date();
  return [startOfDay(a), b];
}

function logo(small) {
  return h("div", { class: "logo" + (small ? " small" : "") },
    h("span", { class: "logo-mark", html: `<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="22" fill="#FFB020"/><path d="M24 9l4.2 9.2 10 1.1-7.5 6.8 2.1 9.9L24 31l-8.8 5 2.1-9.9-7.5-6.8 10-1.1z" fill="#fff"/></svg>` }),
    h("span", {}, "Parlak ", h("b", {}, "Sınıf")));
}
function demoBanner() {
  if (LIVE) return null;
  return h("div", { class: "demo-banner" }, "Deneme modu: veriler sadece bu cihazda tutulur, velilere gerçek bildirim gitmez.");
}

// ---------------- durum ----------------
let session = null;
const state = { classes: [], cls: null, students: [], skills: [], totals: {}, photos: {}, selected: new Set(), tab: "puan", report: { p: "hafta", custom: {} } };

// ---------------- yönlendirme ----------------
async function render() {
  try {
    session = await api.getSession();
    const hash = location.hash || "#/";
    if (!session) return renderLogin();
    if (session.role === "parent") return renderParent();
    const b = hash.match(/^#\/tahta\/([^/]+)/);
    if (b) return renderBoard(b[1]);
    const k = hash.match(/^#\/kartlar\/([^/]+)/);
    if (k) return renderCards(k[1]);
    document.body.classList.remove("board-mode");
    const m = hash.match(/^#\/sinif\/([^/]+)(?:\/(\w+))?/);
    if (m) return renderClass(m[1], m[2] || "puan");
    return renderHome();
  } catch (e) { errToast(e); }
}
window.addEventListener("hashchange", render);
api.onAuthChange?.(() => {});

function shell(main, { back } = {}) {
  const header = h("header", { class: "topbar" },
    back ? h("a", { class: "icon-btn", href: back, "aria-label": "Geri" }, "←") : null,
    h("a", { href: "#/", class: "brand" }, logo(true)),
    h("div", { class: "spacer" }),
    session?.role === "teacher" ? h("span", { class: "muted small hide-sm" }, session.user.email || "") : null,
    h("button", { class: "btn ghost sm", onclick: logout }, "Çıkış"));
  $app.replaceChildren(demoBanner() || "", header, h("main", { class: "container" }, main));
}
async function logout() {
  if (session?.role === "parent" && LIVE) {
    const ok = await confirmBox("Çıkış yaparsanız tekrar girmek için çocuğunuzun kodunu yeniden yazmanız gerekir.", "Çıkış yap");
    if (!ok) return;
  }
  await api.signOut(); location.hash = "#/"; render();
}

// ---------------- giriş ----------------
function renderLogin() {
  let signup = false;
  const email = h("input", { type: "email", placeholder: "E-posta", autocomplete: "username", required: true });
  const pass = h("input", { type: "password", placeholder: "Şifre (en az 6 karakter)", autocomplete: "current-password", required: true, minlength: 6 });
  const submit = h("button", { class: "btn primary block", type: "submit" }, "Giriş yap");
  const switchLink = h("button", { class: "link", type: "button" }, "Hesabın yok mu? Kayıt ol");
  switchLink.onclick = () => { signup = !signup; submit.textContent = signup ? "Kayıt ol" : "Giriş yap"; switchLink.textContent = signup ? "Hesabın var mı? Giriş yap" : "Hesabın yok mu? Kayıt ol"; };
  const form = h("form", { class: "stack", onsubmit: (e) => { e.preventDefault(); busy(submit, async () => {
    const r = signup ? await api.signUpTeacher(email.value.trim(), pass.value) : await api.signInTeacher(email.value.trim(), pass.value);
    if (r?.needsConfirm) { toast("E-postanıza gelen onay bağlantısına tıklayın, sonra giriş yapın."); return; }
    location.hash = "#/"; render();
  }); } }, email, pass, submit, switchLink);

  $app.replaceChildren(demoBanner() || "", h("div", { class: "login" },
    h("div", { class: "login-hero" }, logo(),
      h("h1", {}, "Sınıfınızın her güzel anı, velinin cebinde."),
      h("p", { class: "muted" }, "Puan verin, duyuru ve ödev paylaşın. Veliler anında haberdar olsun.")),
    h("div", { class: "login-cards" },
      h("section", { class: "card" }, h("h2", {}, "👩‍🏫 Öğretmen"), form,
        !LIVE ? h("button", { class: "btn ghost block", onclick: async (e) => busy(e.target, async () => { await api.seedDemo(); location.hash = "#/"; render(); }) }, "Örnek sınıfla dene") : null),
      h("section", { class: "card" }, h("h2", {}, "👨‍👩‍👧 Veli"),
        h("p", { class: "muted" }, "Öğretmeninizin verdiği kodla çocuğunuzun puanlarını, ödevlerini ve duyuruları takip edin."),
        h("button", { class: "btn secondary block", onclick: (e) => busy(e.target, async () => { await api.startParent(); location.hash = "#/veli"; render(); }) }, "Veli olarak devam et")))));
}

// ---------------- öğretmen: ana sayfa ----------------
async function renderHome() {
  state.classes = await api.listClasses();
  const since = periodRange("hafta")[0].toISOString();
  const cards = [];
  let totalStudents = 0, weekPts = 0, linked = 0;
  for (const c of state.classes) {
    const [studs, evs, links] = await Promise.all([api.listStudents(c.id), api.listEvents(c.id, since), api.listLinks(c.id)]);
    const wp = evs.reduce((a, e) => a + e.points, 0);
    totalStudents += studs.length; weekPts += wp; linked += new Set(links.map((l) => l.student_id)).size;
    cards.push(h("a", { class: "card class-card", href: `#/sinif/${c.id}/puan` },
      h("div", { class: "class-card-top" }, h("h3", {}, c.name), h("span", { class: "pill" }, studs.length + " öğrenci")),
      h("div", { class: "class-card-bottom" }, h("span", { class: "big-num pos" }, sign(wp)), h("span", { class: "muted small" }, "bu hafta"))));
  }
  const name = h("input", { placeholder: "Sınıf adı (ör. 4/D)", required: true, maxlength: 60 });
  const add = h("form", { class: "row", onsubmit: (e) => { e.preventDefault(); busy(e.submitter, async () => { const c = await api.createClass(name.value.trim()); location.hash = `#/sinif/${c.id}/ayar`; }); } },
    name, h("button", { class: "btn primary", type: "submit" }, "Sınıf oluştur"));

  shell(h("div", { class: "stack lg" },
    h("div", {}, h("h1", {}, "Merhaba 👋"), h("p", { class: "muted" }, "Bir sınıfa dokunun ve puan vermeye başlayın.")),
    state.classes.length ? h("div", { class: "stats" },
      stat("Öğrenci", totalStudents), stat("Bu hafta puan", sign(weekPts), "pos"), stat("Veli bağlı", `${linked}/${totalStudents}`)) : null,
    h("div", { class: "grid cards" }, cards),
    h("section", { class: "card" }, h("h3", {}, "Yeni sınıf"), h("p", { class: "muted small" }, "Beceri listeniz yeni sınıfa otomatik eklenir, sonra dilediğiniz gibi düzenlersiniz."), add)));
}
function stat(label, value, cls = "") { return h("div", { class: "stat card" }, h("div", { class: "muted small" }, label), h("div", { class: "big-num " + cls }, value)); }

// ---------------- öğretmen: sınıf ----------------
const TABS = [["puan", "⭐ Puan"], ["duyuru", "📢 Duyurular"], ["odev", "📚 Ödevler"], ["rapor", "📊 Raporlar"], ["ayar", "⚙️ Sınıf ayarları"]];
async function loadClass(id) {
  const classes = await api.listClasses();
  const cls = classes.find((c) => c.id === id);
  if (!cls) { location.hash = "#/"; return null; }
  if (state.cls?.id !== id) state.selected.clear();
  state.cls = cls;
  [state.students, state.skills, state.totals] = await Promise.all([api.listStudents(id), api.listSkills(id), api.studentTotals(id)]);
  state.photos = await api.photoUrls(state.students.filter((s) => s.photo_path && !s.photo_pending).map((s) => s.photo_path));
  return cls;
}
async function renderClass(id, tab) {
  const cls = await loadClass(id);
  if (!cls) return;
  state.tab = tab;
  const tabs = h("nav", { class: "tabs" }, TABS.map(([k, l]) => h("a", { href: `#/sinif/${id}/${k}`, class: k === tab ? "active" : "" }, l)));
  const body = h("div", {});
  shell(h("div", { class: "stack" }, h("div", { class: "class-head" }, h("h1", {}, cls.name), h("span", { class: "muted" }, state.students.length + " öğrenci")), tabs, body), { back: "#/" });
  const views = { puan: viewPoints, duyuru: viewAnnouncements, odev: viewHomework, rapor: viewReports, ayar: viewSettings };
  await (views[tab] || viewPoints)(body);
}

// ---- puan verme
function viewPoints(root) {
  const { students } = state;
  if (!students.length) {
    root.append(h("div", { class: "card empty" }, h("p", {}, "Bu sınıfta henüz öğrenci yok."), h("a", { class: "btn primary", href: `#/sinif/${state.cls.id}/ayar` }, "Öğrenci ekle")));
    return;
  }
  const countEl = h("span", { class: "count" }, "0");
  const giveBtn = h("button", { class: "btn primary", disabled: true, onclick: () => openGiveDialog() }, "Puan ver ", countEl);
  const info = h("span", { class: "muted" }, "Puan vermek için öğrencilere dokunun");
  const grid = h("div", { class: "grid students" });
  const refresh = () => {
    const n = state.selected.size;
    countEl.textContent = n; giveBtn.disabled = n === 0;
    info.textContent = n ? `${n} öğrenci seçili` : "Puan vermek için öğrencilere dokunun";
    grid.querySelectorAll(".student").forEach((el) => el.classList.toggle("sel", state.selected.has(el.dataset.id)));
  };
  for (const s of students) {
    grid.append(h("div", { class: "student card", "data-id": s.id, role: "button", tabindex: 0,
      onclick: () => { state.selected.has(s.id) ? state.selected.delete(s.id) : state.selected.add(s.id); refresh(); },
      onkeydown: (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.currentTarget.click(); } } },
      h("button", { class: "info-btn", title: "Öğrenci ayrıntısı", "aria-label": s.display_name + " ayrıntı", onclick: (e) => { e.stopPropagation(); openStudent(s); } }, "i"),
      h("span", { class: "check" }, "✓"),
      avatar(s.display_name, 52, photoOf(s)),
      h("div", { class: "s-name" }, s.display_name),
      h("div", { class: "s-pts" }, h("b", {}, state.totals[s.id] || 0), " puan")));
  }
  root.append(
    h("div", { class: "row wrap" },
      h("button", { class: "btn ghost sm", onclick: () => pickRandom(students) }, "🎲 Rastgele öğrenci"),
      h("a", { class: "btn ghost sm", href: `#/tahta/${state.cls.id}` }, "🖥️ Tahta ekranı")),
    h("div", { class: "toolbar card" }, info, h("div", { class: "spacer" }),
      h("button", { class: "btn ghost sm", onclick: () => { students.forEach((s) => state.selected.add(s.id)); refresh(); } }, "Tümünü seç"),
      h("button", { class: "btn ghost sm", onclick: () => { state.selected.clear(); refresh(); } }, "Temizle"),
      giveBtn),
    grid);
  refresh();
}

function openGiveDialog() {
  const ids = [...state.selected];
  let kind = "pos";
  const note = h("input", { placeholder: "Not ekle (isteğe bağlı, veliye gider)", maxlength: 200 });
  const list = h("div", { class: "skill-grid" });
  const tabPos = h("button", { class: "seg active" }, "Olumlu");
  const tabNeg = h("button", { class: "seg" }, "Geliştirilmeli");
  const draw = () => {
    tabPos.classList.toggle("active", kind === "pos"); tabNeg.classList.toggle("active", kind === "neg");
    const skills = state.skills.filter((k) => (kind === "pos" ? k.points > 0 : k.points < 0));
    list.replaceChildren(...skills.map((k) => h("button", { class: "skill " + kind, onclick: (e) => give(k, e.currentTarget) },
      h("span", { class: "skill-emoji" }, k.emoji), h("span", { class: "skill-name" }, k.name), h("span", { class: "skill-pts" }, sign(k.points)))),
      skills.length ? "" : h("p", { class: "muted" }, "Bu grupta beceri yok. Sınıf ayarlarından ekleyebilirsiniz."));
  };
  tabPos.onclick = () => { kind = "pos"; draw(); };
  tabNeg.onclick = () => { kind = "neg"; draw(); };
  const close = modal("Puan ver", h("div", { class: "stack" },
    h("p", { class: "muted" }, `${ids.length} öğrenciye uygulanacak`),
    h("div", { class: "segmented" }, tabPos, tabNeg), note, list), { wide: true });
  draw();
  async function give(skill, btn) {
    await busy(btn, async () => {
      const evs = await api.givePoints(state.cls.id, ids, skill, note.value.trim());
      close();
      state.selected.clear();
      api.notify("puan", evs.map((e) => e.id)).catch(() => {});
      toast(`${skill.emoji} ${sign(skill.points)} ${skill.name} · ${ids.length} öğrenci`, {
        label: "Geri al", fn: async () => { for (const e of evs) await api.deleteEvent(e.id); toast("Geri alındı"); render(); },
      });
      render();
    });
  }
}

async function openStudent(s) {
  const [evs, links] = await Promise.all([api.listStudentEvents(s.id, 40), api.listLinks(state.cls.id)]);
  const total = state.totals[s.id] || 0;
  const since = periodRange("hafta")[0].toISOString();
  const week = evs.filter((e) => e.created_at >= since).reduce((a, e) => a + e.points, 0);
  const by = {};
  for (const e of evs) by[e.skill_name] = (by[e.skill_name] || 0) + e.points;
  const parentCount = links.filter((l) => l.student_id === s.id).length;
  const list = h("div", { class: "event-list" }, evs.length ? evs.map((e) => h("div", { class: "event" },
    h("span", { class: "ev-emoji" }, e.emoji),
    h("div", { class: "ev-main" }, h("div", {}, e.skill_name), h("div", { class: "muted small" }, fmtDateTime(e.created_at) + (e.note ? " · " + e.note : ""))),
    h("b", { class: e.points > 0 ? "pos" : "neg" }, sign(e.points)),
    h("button", { class: "icon-btn sm", title: "Bu puanı sil", onclick: async (ev) => { if (await confirmBox("Bu puan kaydı silinsin mi?")) { await api.deleteEvent(e.id); ev.target.closest(".event").remove(); state.totals = await api.studentTotals(state.cls.id); } } }, "🗑"))) : h("p", { class: "muted" }, "Henüz puan yok."));
  modal(s.display_name, h("div", { class: "stack" },
    h("div", { class: "stats" }, stat("Toplam", total, total >= 0 ? "pos" : "neg"), stat("Bu hafta", sign(week), week >= 0 ? "pos" : "neg"), stat("Bağlı veli", parentCount)),
    h("h3", {}, "Becerilere göre (son 40 kayıt)"),
    breakdown(by),
    h("h3", {}, "Son puanlar"), list), { wide: true });
}

function breakdown(by) {
  const rows = Object.entries(by).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 10);
  if (!rows.length) return h("p", { class: "muted" }, "Veri yok.");
  const max = Math.max(...rows.map((r) => Math.abs(r[1])));
  return h("div", { class: "bars" }, rows.map(([k, v]) => h("div", { class: "bar-row" },
    h("span", { class: "bar-label" }, k),
    h("div", { class: "bar-track" }, h("div", { class: "bar-fill " + (v >= 0 ? "pos" : "neg"), style: { width: (Math.abs(v) / max) * 100 + "%" } })),
    h("b", { class: v >= 0 ? "pos" : "neg" }, sign(v)))));
}

// ---- duyurular
async function viewAnnouncements(root) {
  const list = await api.listAnnouncements(state.cls.id);
  const text = h("textarea", { rows: 3, placeholder: "Velilere duyurunuzu yazın…", maxlength: 2000, required: true });
  const file = h("input", { type: "file", accept: "image/*" });
  const form = h("form", { class: "card stack", onsubmit: (e) => { e.preventDefault(); busy(e.submitter, async () => {
    const a = await api.createAnnouncement(state.cls.id, text.value.trim(), file.files[0]);
    api.notify("duyuru", [a.id]).catch(() => {});
    toast("📢 Duyuru paylaşıldı, velilere bildirim gitti");
    render();
  }); } },
    h("h3", {}, "Yeni duyuru"), text,
    h("label", { class: "file-label" }, "📷 Fotoğraf ekle (isteğe bağlı) ", file),
    h("div", { class: "row end" }, h("button", { class: "btn primary", type: "submit" }, "Paylaş")));
  const items = await Promise.all(list.map(annCard(true)));
  root.append(h("div", { class: "stack" }, form, items.length ? items : h("p", { class: "muted center" }, "Henüz duyuru yok.")));
}
const annCard = (canDelete) => async (a) => {
  const img = a.image_path ? await api.imageUrl(a.image_path) : null;
  return h("article", { class: "card ann" },
    h("div", { class: "row" }, h("span", { class: "muted small" }, fmtDateTime(a.created_at)), h("div", { class: "spacer" }),
      canDelete ? h("button", { class: "icon-btn sm", title: "Sil", onclick: async () => { if (await confirmBox("Duyuru silinsin mi? Veliler artık göremez.")) { await api.deleteAnnouncement(a.id); render(); } } }, "🗑") : null),
    h("p", { class: "ann-body" }, a.body),
    img ? h("img", { src: img, alt: "Duyuru fotoğrafı", class: "ann-img", loading: "lazy" }) : null);
};

// ---- ödevler
async function viewHomework(root) {
  const [list, status] = await Promise.all([api.listHomework(state.cls.id), api.listHomeworkStatus(state.cls.id)]);
  const title = h("input", { placeholder: "Ödev başlığı (ör. Matematik s. 84-85)", required: true, maxlength: 120 });
  const details = h("textarea", { rows: 2, placeholder: "Açıklama (isteğe bağlı)", maxlength: 2000 });
  const due = h("input", { type: "date" });
  const form = h("form", { class: "card stack", onsubmit: (e) => { e.preventDefault(); busy(e.submitter, async () => {
    const hw = await api.createHomework(state.cls.id, { title: title.value.trim(), details: details.value.trim() || null, due_date: due.value || null });
    api.notify("odev", [hw.id]).catch(() => {});
    toast("📚 Ödev paylaşıldı, velilere bildirim gitti");
    render();
  }); } },
    h("h3", {}, "Yeni ödev"), title, details,
    h("label", { class: "row" }, h("span", { class: "muted" }, "Teslim tarihi"), due),
    h("div", { class: "row end" }, h("button", { class: "btn primary", type: "submit" }, "Paylaş")));
  const n = state.students.length;
  const today = new Date().toISOString().slice(0, 10);
  const cards = list.map((hw) => {
    const done = new Set(status.filter((s) => s.homework_id === hw.id).map((s) => s.student_id));
    const late = hw.due_date && hw.due_date < today;
    const detail = h("div", { class: "hw-students hidden" }, state.students.map((s) => {
      const cb = h("input", { type: "checkbox", checked: done.has(s.id) });
      cb.onchange = async () => { try { await api.setHomeworkDone(hw.id, s.id, cb.checked); cb.checked ? done.add(s.id) : done.delete(s.id); prog.textContent = `${done.size}/${n} yaptı`; } catch (e) { cb.checked = !cb.checked; errToast(e); } };
      return h("label", { class: "hw-student" }, cb, s.display_name);
    }));
    const prog = h("span", { class: "pill " + (done.size === n ? "ok" : "") }, `${done.size}/${n} yaptı`);
    return h("article", { class: "card hw" },
      h("div", { class: "row" }, h("h3", {}, hw.title), h("div", { class: "spacer" }), prog,
        h("button", { class: "icon-btn sm", title: "Sil", onclick: async () => { if (await confirmBox("Ödev silinsin mi?")) { await api.deleteHomework(hw.id); render(); } } }, "🗑")),
      hw.details ? h("p", {}, hw.details) : null,
      h("div", { class: "row" }, hw.due_date ? h("span", { class: "muted small" + (late ? " neg" : "") }, (late ? "Süresi geçti: " : "Teslim: ") + fmtDate(hw.due_date)) : null,
        h("div", { class: "spacer" }), h("button", { class: "link", onclick: () => detail.classList.toggle("hidden") }, "Kim yaptı?")),
      detail);
  });
  root.append(h("div", { class: "stack" }, form, h("p", { class: "muted small" }, "Veliler ödevi yaptığında uygulamadan işaretler; siz de buradan işaretleyebilirsiniz."), cards.length ? cards : h("p", { class: "muted center" }, "Henüz ödev yok.")));
}

// ---- raporlar
async function viewReports(root) {
  const r = state.report;
  const [from, to] = periodRange(r.p, r.custom);
  const evs = (await api.listEvents(state.cls.id, from.toISOString())).filter((e) => new Date(e.created_at) <= to);
  const n = state.students.length || 1;
  const sum = evs.reduce((a, e) => a + e.points, 0);
  const per = {};
  for (const s of state.students) per[s.id] = 0;
  for (const e of evs) per[e.student_id] = (per[e.student_id] || 0) + e.points;
  const ranking = state.students.map((s) => ({ s, v: per[s.id] || 0 })).sort((a, b) => b.v - a.v);
  const best = ranking[0];
  const seg = h("div", { class: "segmented" }, [["gun", "Bugün"], ["hafta", "Bu hafta"], ["ay", "Bu ay"], ["ozel", "Tarih seç"]].map(([k, l]) =>
    h("button", { class: "seg" + (r.p === k ? " active" : ""), onclick: () => { r.p = k; render(); } }, l)));
  const customRow = r.p === "ozel" ? h("div", { class: "row" },
    h("input", { type: "date", value: r.custom.from || "", onchange: (e) => { r.custom.from = e.target.value; render(); } }),
    h("span", {}, "–"),
    h("input", { type: "date", value: r.custom.to || "", onchange: (e) => { r.custom.to = e.target.value; render(); } })) : null;

  // günlük grafik
  const days = [];
  for (let d = startOfDay(from); d <= to && days.length < 62; d = new Date(d.getTime() + 864e5)) days.push(new Date(d));
  const dayVals = days.map((d) => { const k = d.toDateString(); return evs.filter((e) => new Date(e.created_at).toDateString() === k).reduce((a, e) => a + e.points, 0) / n; });
  const skillAgg = {};
  for (const e of evs) skillAgg[e.skill_name] = (skillAgg[e.skill_name] || 0) + e.points;
  const max = Math.max(1, ...ranking.map((x) => Math.abs(x.v)));

  root.append(h("div", { class: "stack" },
    h("div", { class: "row wrap" }, seg, customRow, h("span", { class: "muted small" }, `${fmtDate(from.toISOString())} – ${fmtDate(to.toISOString())}`)),
    h("div", { class: "stats" }, stat("Öğrenci", state.students.length), stat("Öğrenci başına ortalama", (sum / n).toFixed(1).replace(".", ",")),
      stat("En yüksek", best ? `${sign(best.v)} ${best.s.display_name}` : "–", "pos"), stat("Toplam puan", sign(sum), sum >= 0 ? "pos" : "neg")),
    h("section", { class: "card" }, h("h3", {}, "Sıralama"),
      h("div", { class: "rank" }, ranking.map((x, i) => h("button", { class: "rank-row", onclick: () => openStudent(x.s) },
        h("span", { class: "rank-no" + (i < 3 ? " top" + (i + 1) : "") }, i + 1), avatar(x.s.display_name, 34, photoOf(x.s)), h("span", { class: "rank-name" }, x.s.display_name),
        h("div", { class: "bar-track" }, h("div", { class: "bar-fill " + (x.v >= 0 ? "pos" : "neg"), style: { width: (Math.abs(x.v) / max) * 100 + "%" } })),
        h("b", { class: x.v >= 0 ? "pos" : "neg" }, sign(x.v)))))),
    h("section", { class: "card" }, h("h3", {}, "Günlük ivme"), h("p", { class: "muted small" }, "Öğrenci başına ortalama puan"), chart(days, dayVals)),
    h("section", { class: "card" }, h("h3", {}, "Becerilere göre"), breakdown(skillAgg))));
}
function chart(days, vals) {
  if (!days.length) return h("p", { class: "muted" }, "Veri yok.");
  const W = 640, H = 200, pad = 26, bw = (W - pad * 2) / days.length;
  const max = Math.max(1, ...vals.map(Math.abs));
  const short = days.length > 14;
  let svg = `<svg viewBox="0 0 ${W} ${H + 30}" class="chart" role="img" aria-label="Günlük ortalama puan grafiği">`;
  svg += `<line x1="${pad}" y1="${H}" x2="${W - pad}" y2="${H}" class="axis"/>`;
  vals.forEach((v, i) => {
    const bh = (Math.abs(v) / max) * (H - 30);
    const x = pad + i * bw + bw * 0.18, w = bw * 0.64;
    svg += `<rect x="${x}" y="${H - bh}" width="${w}" height="${bh}" rx="4" class="${v >= 0 ? "pos" : "neg"}"/>`;
    if (v !== 0 && (!short || i % 2 === 0)) svg += `<text x="${x + w / 2}" y="${H - bh - 6}" text-anchor="middle" class="val">${v.toFixed(1).replace(".", ",")}</text>`;
    if (!short || i % Math.ceil(days.length / 10) === 0) svg += `<text x="${x + w / 2}" y="${H + 18}" text-anchor="middle" class="lbl">${days[i].toLocaleDateString("tr-TR", short ? { day: "numeric", month: "numeric" } : { day: "numeric", weekday: "short" })}</text>`;
  });
  svg += "</svg>";
  return h("div", { html: svg });
}

// ---- sınıf ayarları
async function viewSettings(root) {
  const cls = state.cls;
  const links = await api.listLinks(cls.id);
  const linkedCount = (sid) => links.filter((l) => l.student_id === sid).length;

  // öğrenciler
  const names = h("textarea", { rows: 4, placeholder: "Her satıra bir öğrenci adı yazın.\nİpucu: listeyi e-Okul'dan kopyalayıp yapıştırabilirsiniz." });
  const addForm = h("form", { class: "stack", onsubmit: (e) => { e.preventDefault(); busy(e.submitter, async () => {
    const arr = names.value.split(/\n+/).map((x) => x.replace(/^\s*\d+[\s.\-)]+/, "").trim()).filter(Boolean).map((x) => x.slice(0, 60));
    if (!arr.length) return;
    await api.addStudents(cls.id, arr); toast(`${arr.length} öğrenci eklendi`); render();
  }); } }, names, h("div", { class: "row end" }, h("button", { class: "btn primary", type: "submit" }, "Öğrencileri ekle")));
  const studRows = state.students.map((s) => h("div", { class: "list-row" },
    avatar(s.display_name, 34, photoOf(s)), h("span", { class: "grow" }, s.display_name, s.photo_pending ? h("span", { class: "pill warn" }, "fotoğraf onay bekliyor") : null),
    h("button", { class: "icon-btn sm", title: "Fotoğraf yükle", onclick: () => choosePhoto(s.id, render) }, "📷"),
    s.photo_path ? h("button", { class: "icon-btn sm", title: "Fotoğrafı kaldır", onclick: async () => { if (await confirmBox(`${s.display_name} için fotoğraf kaldırılsın mı?`, "Kaldır")) { await api.removeStudentPhoto(s.id); render(); } } }, "🚫") : null,
    h("span", { class: "code", title: "Veli kodu" }, s.invite_code),
    h("button", { class: "icon-btn sm", title: "Kodu yenile (eski kod geçersiz olur)", onclick: async () => { if (await confirmBox(`${s.display_name} için yeni veli kodu üretilsin mi? Eski kod çalışmaz; daha önce bağlanan veliler bağlı kalır.`, "Yenile")) { await api.regenerateCode(s.id); render(); } } }, "🔄"),
    h("span", { class: "pill " + (linkedCount(s.id) ? "ok" : "") }, linkedCount(s.id) ? `${linkedCount(s.id)} veli` : "veli yok"),
    h("button", { class: "icon-btn sm", title: "Adı düzenle", onclick: async () => { const n = await promptBox("Öğrencinin adı", s.display_name); if (n && n.trim()) { await api.renameStudent(s.id, n.trim().slice(0, 60)); render(); } } }, "✏️"),
    h("button", { class: "icon-btn sm", title: "Öğrenciyi sil", onclick: async () => { if (await confirmBox(`${s.display_name} ve tüm puanları silinsin mi? Bu geri alınamaz.`)) { await api.deleteStudent(s.id); render(); } } }, "🗑")));

  // beceriler
  const skillSection = (kind) => {
    const list = state.skills.filter((k) => (kind === "pos" ? k.points > 0 : k.points < 0));
    return h("div", { class: "stack sm" }, list.map((k) => skillRow(k)), skillAddForm(kind));
  };

  const pending = state.students.filter((s) => s.photo_path && s.photo_pending);
  const pendingUrls = pending.length ? await api.photoUrls(pending.map((s) => s.photo_path)) : {};
  const pendingSection = pending.length ? h("section", { class: "card stack pending-photos" },
    h("h3", {}, `📷 Onay bekleyen fotoğraflar (${pending.length})`),
    h("p", { class: "muted small" }, "Veliler bu fotoğrafları yükledi. Onaylamadığınız fotoğraf sınıf ekranında ve tahtada görünmez."),
    h("div", { class: "pending-grid" }, pending.map((s) => h("div", { class: "pending-item" },
      h("img", { src: pendingUrls[s.photo_path] || "", alt: s.display_name }),
      h("b", {}, s.display_name),
      h("div", { class: "row center" },
        h("button", { class: "btn primary sm", onclick: (e) => busy(e.target, async () => { await api.approvePhoto(s.id); toast("Fotoğraf onaylandı"); render(); }) }, "Onayla"),
        h("button", { class: "btn danger sm", onclick: (e) => busy(e.target, async () => { await api.removeStudentPhoto(s.id); toast("Fotoğraf reddedildi ve silindi"); render(); }) }, "Reddet")))))) : null;

  root.append(h("div", { class: "stack" },
    pendingSection,
    h("section", { class: "card" }, h("h3", {}, `Öğrenciler (${state.students.length})`),
      h("p", { class: "muted small" }, "Velinin çocuğunu eklemesi için her öğrencinin yanında bir veli kodu var. Bu kodu sadece o öğrencinin velisine verin."),
      h("div", { class: "list" }, studRows), h("h4", {}, "Öğrenci ekle"), addForm),
    h("section", { class: "card" }, h("h3", {}, "Olumlu beceriler"), skillSection("pos")),
    h("section", { class: "card" }, h("h3", {}, "Geliştirilmeli beceriler"), skillSection("neg")),
    h("section", { class: "card stack" }, h("h3", {}, "Veli bildirimleri"),
      h("label", { class: "consent" }, h("input", { type: "checkbox", checked: cls.notify_negative, onchange: async (e) => { try { await api.updateClass(cls.id, { notify_negative: e.target.checked }); cls.notify_negative = e.target.checked; toast("Kaydedildi"); } catch (er) { e.target.checked = !e.target.checked; errToast(er); } } }),
        h("span", {}, "Geliştirilmeli puanlarında da veliye bildirim gönder")),
      h("p", { class: "muted small" }, "Olumlu puanlar, duyurular ve ödevler için bildirim her zaman gider. Çocuk aynı anda birkaç puan alırsa veliye tek bildirimde birleştirilerek gider.")),
    h("section", { class: "card stack" }, h("h3", {}, "Öğrenci fotoğrafları"),
      h("label", { class: "consent" }, h("input", { type: "checkbox", checked: cls.photo_approval !== false, onchange: async (e) => { try { await api.updateClass(cls.id, { photo_approval: e.target.checked }); cls.photo_approval = e.target.checked; toast("Kaydedildi"); } catch (er) { e.target.checked = !e.target.checked; errToast(er); } } }),
        h("span", {}, "Velinin yüklediği fotoğraf, ben onaylayınca görünsün")),
      h("p", { class: "muted small" }, "Veliler çocuklarının fotoğrafını kendileri değiştirebilir. Her fotoğraf yüklenmeden önce cihazda otomatik olarak kontrol edilir; uygunsuz görünen fotoğraf yüklenmez ve veliye uyarı çıkar.")),
    h("section", { class: "card stack" }, h("h3", {}, "Veli davet kartları"),
      h("p", { class: "muted small" }, "Her öğrencinin kodu ve kısa kurulum anlatımı olan kartları yazdırıp velilere dağıtın."),
      h("div", { class: "row" }, h("a", { class: "btn secondary", href: `#/kartlar/${cls.id}` }, "🖨️ Kartları hazırla"))),
    h("section", { class: "card stack" }, h("h3", {}, "Sınıf"),
      h("div", { class: "row" }, h("button", { class: "btn ghost", onclick: async () => { const n = await promptBox("Sınıf adı", cls.name); if (n && n.trim()) { await api.updateClass(cls.id, { name: n.trim().slice(0, 60) }); render(); } } }, "Adını değiştir"),
        h("button", { class: "btn danger", onclick: async () => { if (await confirmBox(`"${cls.name}" sınıfı, tüm öğrencileri, puanları, duyuruları ve ödevleriyle birlikte silinsin mi? Bu geri alınamaz.`, "Sınıfı sil")) { await api.deleteClass(cls.id); location.hash = "#/"; } } }, "Sınıfı sil")))));
}
function skillRow(k) {
  const emoji = h("input", { value: k.emoji, class: "emoji-in", maxlength: 4, "aria-label": "Simge" });
  const name = h("input", { value: k.name, maxlength: 60, class: "grow", "aria-label": "Beceri adı" });
  const pts = h("input", { type: "number", value: Math.abs(k.points), min: 1, max: 50, class: "pts-in", "aria-label": "Puan" });
  const save = async () => {
    const p = Math.max(1, Math.min(50, parseInt(pts.value, 10) || 1)) * (k.points > 0 ? 1 : -1);
    if (!name.value.trim()) { name.value = k.name; return; }
    if (name.value.trim() === k.name && p === k.points && emoji.value === k.emoji) return;
    try { await api.updateSkill(k.id, { name: name.value.trim(), points: p, emoji: emoji.value || "⭐" }); Object.assign(k, { name: name.value.trim(), points: p, emoji: emoji.value || "⭐" }); toast("Kaydedildi"); } catch (e) { errToast(e); }
  };
  [emoji, name, pts].forEach((i) => i.addEventListener("change", save));
  return h("div", { class: "skill-row " + (k.points > 0 ? "pos" : "neg") }, emoji, name,
    h("span", { class: "sign" }, k.points > 0 ? "+" : "−"), pts,
    h("button", { class: "icon-btn sm", title: "Beceriyi sil", onclick: async (e) => { if (await confirmBox(`"${k.name}" becerisi silinsin mi? Daha önce verilen puanlar kalır.`)) { await api.deleteSkill(k.id); state.skills = state.skills.filter((x) => x.id !== k.id); e.target.closest(".skill-row").remove(); } } }, "🗑"));
}
function skillAddForm(kind) {
  const emoji = h("input", { value: kind === "pos" ? "⭐" : "⚠️", class: "emoji-in", maxlength: 4, "aria-label": "Simge" });
  const name = h("input", { placeholder: kind === "pos" ? "Yeni olumlu beceri" : "Yeni geliştirilmeli beceri", maxlength: 60, class: "grow", required: true });
  const pts = h("input", { type: "number", value: kind === "pos" ? 5 : 2, min: 1, max: 50, class: "pts-in", "aria-label": "Puan" });
  return h("form", { class: "skill-row add", onsubmit: (e) => { e.preventDefault(); busy(e.submitter, async () => {
    const p = Math.max(1, Math.min(50, parseInt(pts.value, 10) || 1)) * (kind === "pos" ? 1 : -1);
    await api.addSkill(state.cls.id, { name: name.value.trim(), points: p, emoji: emoji.value || "⭐" });
    toast("Beceri eklendi"); render();
  }); } }, emoji, name, h("span", { class: "sign" }, kind === "pos" ? "+" : "−"), pts, h("button", { class: "btn primary sm", type: "submit" }, "Ekle"));
}

// ---------------- veli ----------------
async function renderParent() {
  const children = await api.myChildren();
  const main = h("div", { class: "stack lg" });
  shell(main);
  if (!children.length) { main.append(h("h1", {}, "Hoş geldiniz 👋"), claimForm()); return; }

  const pushCard = await pushPrompt();
  if (pushCard) main.append(pushCard);
  if (!LIVE) {
    const notes = await api.demoNotifications();
    main.append(h("section", { class: "card demo-notes" }, h("h3", {}, "🔔 Gelen bildirimler (deneme)"),
      notes.length ? h("div", { class: "stack sm" }, notes.slice(0, 6).map((n) => h("div", { class: "note" }, h("b", {}, n.title), h("div", {}, n.body), h("div", { class: "muted small" }, ago(n.at))))) : h("p", { class: "muted" }, "Öğretmen puan verdiğinde bildirimler burada görünür.")));
  }
  for (const { student, klass } of children) main.append(await childCard(student, klass));
  main.append(h("details", { class: "card" }, h("summary", {}, "➕ Başka bir çocuk ekle"), claimForm(true)));
}

function claimForm(compact) {
  const codeIn = h("input", { placeholder: "Veli kodu (ör. K7M2PRA)", required: true, maxlength: 12, autocapitalize: "characters", class: "code-in" });
  const consent = h("input", { type: "checkbox", required: true, id: "kvkk" });
  return h("form", { class: (compact ? "" : "card ") + "stack", onsubmit: (e) => { e.preventDefault(); busy(e.submitter, async () => {
    if (!consent.checked) throw new Error("Devam etmek için aydınlatma metnini onaylayın.");
    const s = await api.claimStudent(codeIn.value);
    toast(`${s.display_name || s?.display_name || "Çocuğunuz"} eklendi 🎉`); render();
  }); } },
    compact ? null : h("p", {}, "Öğretmeninizin verdiği veli kodunu yazın."),
    codeIn,
    h("label", { class: "consent" }, consent, h("span", {}, h("a", { href: "veli-aydinlatma.html", target: "_blank", rel: "noopener" }, "Veli aydınlatma metnini"), " okudum. Çocuğumun bilgilerinin bu metinde anlatıldığı şekilde (yurt dışındaki sunucularda saklanması dahil) işlenmesine açık rıza veriyorum.")),
    h("button", { class: "btn primary block", type: "submit" }, "Çocuğumu ekle"));
}

async function pushPrompt() {
  if (!api.pushSupported()) {
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
    if (LIVE && ios && !window.matchMedia("(display-mode: standalone)").matches)
      return h("section", { class: "card hint" }, h("b", {}, "🔔 Bildirim almak için"), h("p", {}, "Safari'de alttaki Paylaş düğmesine dokunun, \"Ana Ekrana Ekle\"yi seçin. Sonra uygulamayı ana ekrandaki simgeden açın."));
    return null;
  }
  if (Notification.permission === "granted" && localStorage.getItem("ps-push") === "1") return null;
  return h("section", { class: "card hint row wrap" }, h("span", { class: "grow" }, "🔔 Çocuğunuz puan aldığında, yeni ödev ya da duyuru geldiğinde haber almak ister misiniz?"),
    h("button", { class: "btn primary", onclick: (e) => busy(e.target, async () => { await api.subscribePush(); localStorage.setItem("ps-push", "1"); toast("Bildirimler açıldı"); render(); }) }, "Bildirimleri aç"));
}

async function childCard(s, klass) {
  const [total, avg, evs, anns, hws, hwStatus] = await Promise.all([
    api.childTotal(s.id), api.classWeekAverage(s.id), api.listStudentEvents(s.id, 60),
    api.listAnnouncements(klass.id), api.listHomework(klass.id), api.listHomeworkStatus(klass.id)]);
  const since = new Date(Date.now() - 7 * 864e5).toISOString();
  const weekEvs = evs.filter((e) => e.created_at >= since);
  const week = weekEvs.reduce((a, e) => a + e.points, 0);
  const by = {}; for (const e of evs) by[e.skill_name] = (by[e.skill_name] || 0) + e.points;
  const done = new Set(hwStatus.filter((x) => x.student_id === s.id).map((x) => x.homework_id));
  const today = new Date().toISOString().slice(0, 10);
  const days = []; for (let i = 6; i >= 0; i--) days.push(startOfDay(new Date(Date.now() - i * 864e5)));
  const dayVals = days.map((d) => evs.filter((e) => new Date(e.created_at).toDateString() === d.toDateString()).reduce((a, e) => a + e.points, 0));

  const sectionTabs = [["akis", "Son puanlar"], ["odev", "Ödevler"], ["duyuru", "Duyurular"], ["gelisim", "Gelişim"]];
  let active = "akis";
  const panel = h("div", {});
  const nav = h("div", { class: "segmented" });
  const annItems = await Promise.all(anns.map(annCard(false)));
  const draw = () => {
    nav.replaceChildren(...sectionTabs.map(([k, l]) => h("button", { class: "seg" + (k === active ? " active" : ""), onclick: () => { active = k; draw(); } }, l)));
    if (active === "akis") panel.replaceChildren(evs.length ? h("div", { class: "event-list" }, evs.slice(0, 30).map((e) => h("div", { class: "event" },
      h("span", { class: "ev-emoji" }, e.emoji), h("div", { class: "ev-main" }, h("div", {}, e.skill_name), h("div", { class: "muted small" }, ago(e.created_at) + (e.note ? " · " + e.note : ""))),
      h("b", { class: e.points > 0 ? "pos" : "neg" }, sign(e.points))))) : h("p", { class: "muted" }, "Henüz puan yok."));
    if (active === "odev") panel.replaceChildren(hws.length ? h("div", { class: "stack sm" }, hws.map((hw) => {
      const cb = h("input", { type: "checkbox", checked: done.has(hw.id) });
      cb.onchange = async () => { try { await api.setHomeworkDone(hw.id, s.id, cb.checked); cb.checked ? done.add(hw.id) : done.delete(hw.id); } catch (e) { cb.checked = !cb.checked; errToast(e); } };
      const late = hw.due_date && hw.due_date < today && !done.has(hw.id);
      return h("div", { class: "card flat hw" }, h("div", { class: "row" }, h("b", { class: "grow" }, hw.title), h("label", { class: "done-toggle" }, cb, "Yaptı")),
        hw.details ? h("p", {}, hw.details) : null,
        hw.due_date ? h("div", { class: "muted small" + (late ? " neg" : "") }, (late ? "Süresi geçti: " : "Teslim: ") + fmtDate(hw.due_date)) : null);
    })) : h("p", { class: "muted" }, "Henüz ödev yok."));
    if (active === "duyuru") panel.replaceChildren(annItems.length ? h("div", { class: "stack sm" }, annItems) : h("p", { class: "muted" }, "Henüz duyuru yok."));
    if (active === "gelisim") panel.replaceChildren(h("div", { class: "stack" }, h("h4", {}, "Son 7 gün"), chart(days, dayVals), h("h4", {}, "Becerilere göre"), breakdown(by)));
  };
  draw();
  const own = s.photo_path ? (await api.photoUrls([s.photo_path]))[s.photo_path] : null;
  const photoBox = h("div", { class: "child-photo" }, avatar(s.display_name, 72, own),
    h("button", { class: "photo-edit", title: "Fotoğrafı değiştir", "aria-label": "Fotoğrafı değiştir", onclick: () => choosePhoto(s.id, render) }, "📷"));
  return h("section", { class: "card child" },
    h("div", { class: "row" }, photoBox, h("div", { class: "grow" }, h("h2", {}, s.display_name), h("div", { class: "muted" }, klass?.name || ""),
        s.photo_pending ? h("div", { class: "pill warn" }, "Fotoğraf öğretmen onayı bekliyor") : null,
        s.photo_path ? h("button", { class: "link small", onclick: async () => { if (await confirmBox("Fotoğraf kaldırılsın mı?", "Kaldır")) { await api.removeStudentPhoto(s.id); render(); } } }, "Fotoğrafı kaldır") : h("button", { class: "link small", onclick: () => choosePhoto(s.id, render) }, "Fotoğraf ekle")),
      h("button", { class: "icon-btn sm", title: "Bu çocuğu kaldır", onclick: async () => { if (await confirmBox(`${s.display_name} bu cihazdan kaldırılsın mı? Tekrar eklemek için kod gerekir.`, "Kaldır")) { await api.leaveChild(s.id); render(); } } }, "✕")),
    h("div", { class: "stats" }, stat("Toplam puan", total, total >= 0 ? "pos" : "neg"), stat("Son 7 gün", sign(week), week >= 0 ? "pos" : "neg"), stat("Sınıf ortalaması (7 gün)", sign(avg))),
    nav, panel);
}


// ---------------- rastgele öğrenci ----------------
function pickRandom(students) {
  if (!students.length) return;
  const nameEl = h("div", { class: "random-name" }, "…");
  const av = h("div", { class: "random-av" });
  const close = modal("🎲 Rastgele öğrenci", h("div", { class: "random-box" }, av, nameEl,
    h("div", { class: "row center" },
      h("button", { class: "btn ghost", onclick: () => spin() }, "Tekrar çek"),
      h("button", { class: "btn primary", onclick: () => { state.selected.clear(); state.selected.add(current.id); close(); if (location.hash.startsWith("#/tahta")) renderBoard(state.cls.id).then(() => openGiveDialog()); else render().then(() => openGiveDialog()); } }, "Puan ver"))));
  let current = null;
  function spin() {
    let i = 0; const steps = 14 + Math.floor(Math.random() * 6);
    const tick = () => {
      current = students[Math.floor(Math.random() * students.length)];
      nameEl.textContent = current.display_name; av.replaceChildren(avatar(current.display_name, 110, photoOf(current)));
      nameEl.classList.toggle("final", i === steps);
      if (i++ < steps) setTimeout(tick, 50 + i * 12);
    };
    tick();
  }
  spin();
}

// ---------------- tahta ekranı ----------------
async function renderBoard(id) {
  const cls = await loadClass(id);
  if (!cls) return;
  document.body.classList.add("board-mode");
  let showRank = false;
  const main = h("div", { class: "board" });
  const draw = async () => {
    const since = periodRange("hafta")[0].toISOString();
    const evs = showRank ? await api.listEvents(id, since) : [];
    const week = {}; for (const e of evs) week[e.student_id] = (week[e.student_id] || 0) + e.points;
    const countEl = h("span", { class: "count" }, state.selected.size);
    const giveBtn = h("button", { class: "btn primary xl", disabled: state.selected.size === 0, onclick: () => openGiveDialog() }, "⭐ Puan ver ", countEl);
    const head = h("div", { class: "board-head" },
      h("a", { class: "btn ghost", href: `#/sinif/${id}/puan` }, "← Çık"),
      h("h1", {}, cls.name), h("div", { class: "spacer" }),
      h("button", { class: "btn ghost xl", onclick: () => pickRandom(state.students) }, "🎲 Rastgele"),
      h("button", { class: "btn ghost xl", onclick: () => { showRank = !showRank; draw(); } }, showRank ? "👥 Öğrenciler" : "🏆 Haftanın sıralaması"),
      h("button", { class: "btn ghost xl", onclick: () => { state.selected.clear(); draw(); } }, "Temizle"),
      giveBtn,
      h("button", { class: "icon-btn", title: "Tam ekran", onclick: () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.() }, "⛶"));
    let body;
    if (showRank) {
      const rank = state.students.map((s) => ({ s, v: week[s.id] || 0 })).sort((a, b) => b.v - a.v);
      const top = rank.slice(0, 3);
      const order = [top[1], top[0], top[2]].filter(Boolean);
      body = h("div", { class: "stack" },
        h("div", { class: "podium" }, order.map((x) => { const place = rank.indexOf(x) + 1; return h("div", { class: "podium-col p" + place },
          avatar(x.s.display_name, place === 1 ? 110 : 88, photoOf(x.s)), h("div", { class: "podium-name" }, x.s.display_name), h("div", { class: "podium-pts" }, sign(x.v) + " puan"),
          h("div", { class: "podium-block" }, place)); })),
        h("div", { class: "board-rank" }, rank.slice(3).map((x, i) => h("div", { class: "board-rank-row" }, h("span", { class: "rank-no" }, i + 4), avatar(x.s.display_name, 44, photoOf(x.s)), h("span", { class: "grow" }, x.s.display_name), h("b", { class: x.v >= 0 ? "pos" : "neg" }, sign(x.v))))));
    } else {
      body = h("div", { class: "grid students big" }, state.students.map((s) => h("div", { class: "student card" + (state.selected.has(s.id) ? " sel" : ""), role: "button", tabindex: 0,
        onclick: () => { state.selected.has(s.id) ? state.selected.delete(s.id) : state.selected.add(s.id); draw(); } },
        h("span", { class: "check" }, "✓"), avatar(s.display_name, 84, photoOf(s)), h("div", { class: "s-name" }, s.display_name), h("div", { class: "s-pts" }, h("b", {}, state.totals[s.id] || 0), " puan"))));
    }
    main.replaceChildren(head, body);
  };
  $app.replaceChildren(demoBanner() || "", main);
  await draw();
}

// ---------------- veli davet kartları ----------------
async function renderCards(id) {
  const cls = await loadClass(id);
  if (!cls) return;
  document.body.classList.remove("board-mode");
  const url = CONFIG.APP_URL || (location.origin + location.pathname);
  const cards = state.students.map((s) => h("div", { class: "invite" },
    h("div", { class: "invite-head" }, logo(true), h("span", { class: "muted small" }, cls.name)),
    h("div", { class: "invite-title" }, "Sayın Veli,"),
    h("p", {}, h("b", {}, s.display_name), " için sınıf puanlarını, ödevleri ve duyuruları telefonunuzdan takip edebilirsiniz."),
    h("ol", {},
      h("li", {}, "Telefonunuzda şu adresi açın: ", h("b", {}, url.replace(/^https?:\/\//, ""))),
      h("li", {}, "\"Veli olarak devam et\"e dokunun."),
      h("li", {}, "Aşağıdaki kodu yazıp bildirimleri açın.")),
    h("div", { class: "invite-code" }, s.invite_code),
    h("p", { class: "tiny muted" }, "Bu kod sadece bu öğrenciye aittir, lütfen başkasıyla paylaşmayın. iPhone'da bildirim için: Safari > Paylaş > Ana Ekrana Ekle.")));
  $app.replaceChildren(
    h("div", { class: "no-print container stack" },
      h("div", { class: "row" }, h("a", { class: "btn ghost", href: `#/sinif/${id}/ayar` }, "← Geri"), h("div", { class: "spacer" }), h("button", { class: "btn primary", onclick: () => window.print() }, "🖨️ Yazdır")),
      h("p", { class: "muted" }, `${state.students.length} kart hazır. A4 sayfaya 8 kart sığar; yazdırıp kesip dağıtabilirsiniz.`),
      LIVE && !CONFIG.APP_URL ? h("p", { class: "muted small" }, "Not: kartlardaki adres şu anki sayfa adresidir.") : null),
    h("div", { class: "invite-sheet" }, cards));
}


// ---------------- fotoğraf seçme ve kontrol ----------------
function choosePhoto(studentId, done) {
  const input = h("input", { type: "file", accept: "image/*", style: { display: "none" } });
  document.body.append(input);
  input.onchange = async () => {
    const file = input.files[0]; input.remove();
    if (!file) return;
    const status = h("p", { class: "center" }, "Fotoğraf kontrol ediliyor…");
    const close = modal("📷 Fotoğraf", h("div", { class: "stack center" }, h("div", { class: "spinner" }), status));
    try {
      const { prepareSquare, checkImage } = await import("./moderation.js");
      const canvas = await prepareSquare(file);
      const res = await checkImage(canvas);
      close();
      if (!res.ok) {
        modal("⚠️ Fotoğraf yüklenmedi", h("div", { class: "stack" }, h("p", {}, res.reason), h("div", { class: "row end" }, h("button", { class: "btn primary", onclick: (e) => e.target.closest(".modal-wrap").remove() }, "Tamam"))));
        return;
      }
      const blob = await new Promise((r) => canvas.toBlob(r, "image/jpeg", 0.85));
      await api.uploadStudentPhoto(studentId, blob);
      const pend = session?.role === "parent";
      toast(pend ? "Fotoğraf yüklendi. Öğretmen onayladığında sınıfta görünecek." : "Fotoğraf güncellendi");
      done?.();
    } catch (e) { close(); errToast(e); }
  };
  input.click();
}

// ---------------- başlat ----------------
if ("serviceWorker" in navigator && location.protocol !== "file:") navigator.serviceWorker.register("sw.js").catch(() => {});
render();
