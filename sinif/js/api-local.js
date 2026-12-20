// Deneme modu: Supabase kurulmadan uygulamayı denemek için. Her şey bu cihazın tarayıcısında saklanır.
import { DEFAULT_SKILLS } from "./defaults.js";

const KEY = "parlak-sinif-deneme";
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2));
const ALPH = "ABCDEFGHJKLMNPRSTUVYZ23456789";
const code = () => Array.from({ length: 7 }, () => ALPH[Math.floor(Math.random() * ALPH.length)]).join("");

let memoryStore = null; // tarayıcı depolamaya izin vermezse geçici bellek
function load() {
  try { return JSON.parse(localStorage.getItem(KEY)) || null; } catch { return null; }
}
function empty() {
  return { session: null, classes: [], students: [], skills: [], events: [], announcements: [], homework: [], hwstatus: [], links: [], notifications: [], images: {} };
}
let db = load() || empty();
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch { memoryStore = db; } };
const now = () => new Date().toISOString();
const PARENT_ID = "deneme-veli";
const TEACHER_ID = "deneme-ogretmen";

export const api = {
  mode: "demo",
  async getSession() { return db.session; },
  onAuthChange() {},
  async signInTeacher(email) { db.session = { user: { id: TEACHER_ID, email }, role: "teacher" }; save(); return db.session; },
  async signUpTeacher(email) { return this.signInTeacher(email); },
  async startParent() { db.session = { user: { id: PARENT_ID }, role: "parent" }; save(); return db.session; },
  async signOut() { db.session = null; save(); },
  async resetDemo() { db = empty(); save(); },

  async seedDemo() {
    db = empty();
    db.session = { user: { id: TEACHER_ID, email: "deneme@ornek.com" }, role: "teacher" };
    const c = await this.createClass("4/D Deneme Sınıfı");
    const names = ["Ada Y.", "Bora K.", "Ceren A.", "Deniz T.", "Ece S.", "Furkan D.", "Gizem O.", "Hakan B.", "Irmak E.", "Kerem U.", "Lale N.", "Mert C."];
    await this.addStudents(c.id, names);
    const studs = db.students.filter((s) => s.class_id === c.id);
    const skills = db.skills.filter((s) => s.class_id === c.id);
    for (let d = 6; d >= 0; d--) {
      for (let i = 0; i < 14; i++) {
        const s = studs[Math.floor(Math.random() * studs.length)];
        const pos = Math.random() < 0.82;
        const pool = skills.filter((k) => (pos ? k.points > 0 : k.points < 0));
        const k = pool[Math.floor(Math.random() * pool.length)];
        const t = new Date(Date.now() - d * 864e5 - Math.random() * 6 * 36e5);
        db.events.push({ id: uid(), class_id: c.id, student_id: s.id, skill_name: k.name, emoji: k.emoji, points: k.points, note: null, created_at: t.toISOString() });
      }
    }
    db.announcements.push({ id: uid(), class_id: c.id, body: "Cuma günü kitap okuma şenliğimiz var. Çocuklarımız sevdikleri bir kitabı getirebilir.", image_path: null, created_at: now() });
    const due = new Date(Date.now() + 2 * 864e5).toISOString().slice(0, 10);
    db.homework.push({ id: uid(), class_id: c.id, title: "Matematik s. 84-85", details: "Bölme problemleri, 1-8. sorular.", due_date: due, created_at: now() });
    save();
    return c;
  },

  // ---- sınıflar
  async listClasses() {
    if (db.session?.role === "parent") {
      const cids = new Set(db.links.map((l) => db.students.find((s) => s.id === l.student_id)?.class_id));
      return db.classes.filter((c) => cids.has(c.id));
    }
    return db.classes.slice().sort((a, b) => a.created_at.localeCompare(b.created_at));
  },
  async createClass(name) {
    const c = { id: uid(), teacher_id: TEACHER_ID, name, notify_negative: true, photo_approval: true, created_at: now() };
    db.classes.push(c);
    DEFAULT_SKILLS.forEach(([n, p, e], i) => db.skills.push({ id: uid(), class_id: c.id, name: n, points: p, emoji: e, sort: i }));
    save(); return c;
  },
  async updateClass(id, patch) { Object.assign(db.classes.find((c) => c.id === id), patch); save(); },
  async deleteClass(id) {
    const sids = new Set(db.students.filter((s) => s.class_id === id).map((s) => s.id));
    db.classes = db.classes.filter((c) => c.id !== id);
    db.students = db.students.filter((s) => s.class_id !== id);
    db.skills = db.skills.filter((s) => s.class_id !== id);
    db.events = db.events.filter((e) => e.class_id !== id);
    db.announcements = db.announcements.filter((a) => a.class_id !== id);
    db.homework = db.homework.filter((h) => h.class_id !== id);
    db.links = db.links.filter((l) => !sids.has(l.student_id));
    db.hwstatus = db.hwstatus.filter((h) => !sids.has(h.student_id));
    save();
  },

  // ---- öğrenciler
  async listStudents(classId) {
    return db.students.filter((s) => s.class_id === classId).sort((a, b) => a.display_name.localeCompare(b.display_name, "tr"));
  },
  async addStudents(classId, names) {
    for (const n of names) db.students.push({ id: uid(), class_id: classId, display_name: n, invite_code: code(), created_at: now() });
    save();
  },
  async renameStudent(id, name) { db.students.find((s) => s.id === id).display_name = name; save(); },
  async deleteStudent(id) {
    db.students = db.students.filter((s) => s.id !== id);
    db.events = db.events.filter((e) => e.student_id !== id);
    db.links = db.links.filter((l) => l.student_id !== id);
    save();
  },
  async regenerateCode(id) { const s = db.students.find((x) => x.id === id); s.invite_code = code(); save(); return s.invite_code; },
  async studentTotals(classId) {
    const m = {};
    for (const e of db.events) if (e.class_id === classId) m[e.student_id] = (m[e.student_id] || 0) + e.points;
    return m;
  },

  // ---- öğrenci fotoğrafları
  async uploadStudentPhoto(studentId, blob) {
    const st = db.students.find((x) => x.id === studentId);
    const klass = db.classes.find((c) => c.id === st.class_id);
    if (st.photo_path) delete db.images[st.photo_path];
    const path = studentId + "/" + uid() + ".jpg";
    db.images[path] = await new Promise((res) => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(blob); });
    st.photo_path = path;
    st.photo_pending = db.session?.role === "parent" && klass.photo_approval !== false;
    save(); return st;
  },
  async removeStudentPhoto(studentId) {
    const st = db.students.find((x) => x.id === studentId);
    if (st.photo_path) delete db.images[st.photo_path];
    st.photo_path = null; st.photo_pending = false; save();
  },
  async approvePhoto(studentId) { db.students.find((x) => x.id === studentId).photo_pending = false; save(); },
  async photoUrls(paths) { return Object.fromEntries(paths.filter(Boolean).map((p) => [p, db.images[p] || null])); },

  // ---- beceriler
  async listSkills(classId) { return db.skills.filter((s) => s.class_id === classId).sort((a, b) => a.sort - b.sort); },
  async addSkill(classId, s) {
    const max = Math.max(0, ...db.skills.filter((k) => k.class_id === classId).map((k) => k.sort));
    const k = { id: uid(), class_id: classId, sort: max + 1, ...s }; db.skills.push(k); save(); return k;
  },
  async updateSkill(id, patch) { Object.assign(db.skills.find((s) => s.id === id), patch); save(); },
  async deleteSkill(id) { db.skills = db.skills.filter((s) => s.id !== id); save(); },

  // ---- puanlar
  async givePoints(classId, studentIds, skill, note) {
    const evs = studentIds.map((sid) => ({ id: uid(), class_id: classId, student_id: sid, skill_name: skill.name, emoji: skill.emoji, points: skill.points, note: note || null, created_at: now() }));
    db.events.push(...evs); save(); return evs;
  },
  async listEvents(classId, sinceISO) {
    return db.events.filter((e) => e.class_id === classId && (!sinceISO || e.created_at >= sinceISO)).sort((a, b) => b.created_at.localeCompare(a.created_at));
  },
  async listStudentEvents(studentId, limit = 50) {
    return db.events.filter((e) => e.student_id === studentId).sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, limit);
  },
  async deleteEvent(id) { db.events = db.events.filter((e) => e.id !== id); save(); },

  // ---- duyurular
  async listAnnouncements(classId) { return db.announcements.filter((a) => a.class_id === classId).sort((a, b) => b.created_at.localeCompare(a.created_at)); },
  async createAnnouncement(classId, body, file) {
    let image_path = null;
    if (file) {
      image_path = "img-" + uid();
      db.images[image_path] = await shrinkToDataUrl(file);
    }
    const a = { id: uid(), class_id: classId, body, image_path, created_at: now() };
    db.announcements.push(a); save(); return a;
  },
  async deleteAnnouncement(id) {
    const a = db.announcements.find((x) => x.id === id);
    if (a?.image_path) delete db.images[a.image_path];
    db.announcements = db.announcements.filter((x) => x.id !== id); save();
  },
  async imageUrl(path) { return db.images[path] || null; },

  // ---- ödevler
  async listHomework(classId) { return db.homework.filter((h) => h.class_id === classId).sort((a, b) => b.created_at.localeCompare(a.created_at)); },
  async createHomework(classId, h) { const r = { id: uid(), class_id: classId, created_at: now(), ...h }; db.homework.push(r); save(); return r; },
  async deleteHomework(id) { db.homework = db.homework.filter((h) => h.id !== id); db.hwstatus = db.hwstatus.filter((s) => s.homework_id !== id); save(); },
  async listHomeworkStatus(classId) {
    const hw = new Set(db.homework.filter((h) => h.class_id === classId).map((h) => h.id));
    return db.hwstatus.filter((s) => hw.has(s.homework_id));
  },
  async setHomeworkDone(homeworkId, studentId, done) {
    db.hwstatus = db.hwstatus.filter((s) => !(s.homework_id === homeworkId && s.student_id === studentId));
    if (done) db.hwstatus.push({ homework_id: homeworkId, student_id: studentId, done_at: now() });
    save();
  },

  // ---- veli bağlantıları
  async listLinks(classId) {
    const sids = new Set(db.students.filter((s) => s.class_id === classId).map((s) => s.id));
    return db.links.filter((l) => sids.has(l.student_id));
  },
  async removeLink(parentId, studentId) { db.links = db.links.filter((l) => !(l.parent_id === parentId && l.student_id === studentId)); save(); },

  // ---- veli
  async claimStudent(c) {
    const s = db.students.find((x) => x.invite_code === String(c).trim().toUpperCase());
    if (!s) throw new Error("Kod bulunamadı. Kodu kontrol edip tekrar deneyin.");
    if (!db.links.some((l) => l.student_id === s.id && l.parent_id === PARENT_ID)) db.links.push({ parent_id: PARENT_ID, student_id: s.id, consent_at: now(), created_at: now() });
    save(); return s;
  },
  async myChildren() {
    return db.links.filter((l) => l.parent_id === PARENT_ID).map((l) => {
      const s = db.students.find((x) => x.id === l.student_id);
      return s && { student: s, klass: db.classes.find((c) => c.id === s.class_id) };
    }).filter(Boolean);
  },
  async leaveChild(studentId) { return this.removeLink(PARENT_ID, studentId); },
  async childTotal(studentId) { return db.events.filter((e) => e.student_id === studentId).reduce((a, e) => a + e.points, 0); },
  async classWeekAverage(studentId) {
    const s = db.students.find((x) => x.id === studentId);
    const since = new Date(Date.now() - 7 * 864e5).toISOString();
    const n = db.students.filter((x) => x.class_id === s.class_id).length || 1;
    const sum = db.events.filter((e) => e.class_id === s.class_id && e.created_at > since).reduce((a, e) => a + e.points, 0);
    return Math.round((sum / n) * 10) / 10;
  },

  // ---- bildirim (deneme modunda veli ekranında görünür)
  pushSupported() { return "Notification" in window; },
  async subscribePush() {
    if (!("Notification" in window)) throw new Error("Bu tarayıcı bildirim desteklemiyor.");
    const p = await Notification.requestPermission();
    if (p !== "granted") throw new Error("Bildirim izni verilmedi.");
    return true;
  },
  async notify(kind, ids) {
    const list = [];
    if (kind === "puan") {
      for (const id of ids) {
        const e = db.events.find((x) => x.id === id); if (!e) continue;
        const klass = db.classes.find((c) => c.id === e.class_id);
        if (e.points < 0 && klass && !klass.notify_negative) continue;
        const s = db.students.find((x) => x.id === e.student_id);
        list.push({ student_id: e.student_id, title: e.points > 0 ? `${e.emoji} ${s.display_name} puan kazandı` : `${s.display_name}: geliştirilmeli`, body: `${e.skill_name} (${e.points > 0 ? "+" : ""}${e.points})` });
      }
    } else {
      const row = (kind === "duyuru" ? db.announcements : db.homework).find((x) => x.id === ids[0]);
      if (row) for (const s of db.students.filter((x) => x.class_id === row.class_id))
        list.push({ student_id: s.id, title: kind === "duyuru" ? "📢 Yeni duyuru" : `📚 Yeni ödev: ${row.title}`, body: kind === "duyuru" ? row.body.slice(0, 140) : (row.due_date ? `Teslim: ${row.due_date}` : "") });
    }
    const linked = new Set(db.links.map((l) => l.student_id));
    // Aynı çocuğa aynı anda giden mesajlar tek bildirimde birleşir
    const grouped = new Map();
    for (const m of list.filter((m) => linked.has(m.student_id))) {
      const g = grouped.get(m.student_id);
      if (g) g.body += " • " + m.body; else grouped.set(m.student_id, { ...m });
    }
    const out = [...grouped.values()].map((m) => ({ ...m, at: now() }));
    // 10 dakika içinde aynı çocuk için gelen puan bildirimi bir öncekiyle birleşir (telefondaki davranışın aynısı)
    for (const m of out) {
      const prev = kind === "puan" && db.notifications.find((n) => n.student_id === m.student_id && n.kind === "puan" && Date.now() - new Date(n.at) < 10 * 60e3);
      if (prev) { prev.body = m.body + " • " + prev.body; prev.at = m.at; prev.count = (prev.count || 1) + 1; db.notifications = [prev, ...db.notifications.filter((n) => n !== prev)]; }
      else db.notifications.unshift({ ...m, kind });
    }
    db.notifications = db.notifications.slice(0, 100); save();
    return { sent: out.length, demo: true };
  },
  async demoNotifications() { return db.notifications; },
};

async function shrinkToDataUrl(file, max = 1000) {
  const img = await createImageBitmap(file);
  const r = Math.min(1, max / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = Math.round(img.width * r); c.height = Math.round(img.height * r);
  c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.8);
}
export { shrinkToDataUrl };
