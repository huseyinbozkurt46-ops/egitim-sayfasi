// Gerçek mod: Supabase (veritabanı, giriş, fotoğraf) + Web Push bildirimleri
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.119.2";
import { CONFIG } from "./config.js";
import { DEFAULT_SKILLS } from "./defaults.js";

const sb = createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_ANON_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
});

const tr = (e) => {
  const m = e?.message || String(e);
  if (/Invalid login credentials/i.test(m)) return new Error("E-posta veya şifre hatalı.");
  if (/already registered/i.test(m)) return new Error("Bu e-posta zaten kayıtlı. Giriş yapmayı deneyin.");
  if (/Password should be/i.test(m)) return new Error("Şifre en az 6 karakter olmalı.");
  if (/Email not confirmed/i.test(m)) return new Error("E-postanıza gelen onay bağlantısına tıklayın.");
  if (/Anonymous sign-ins are disabled/i.test(m)) return new Error("Veli girişi henüz açılmamış (Supabase'de Anonymous sign-ins açılmalı).");
  return new Error(m);
};
const ok = ({ data, error }) => { if (error) throw tr(error); return data; };

async function fetchAll(q) {
  const out = []; let from = 0; const size = 1000;
  for (;;) {
    const { data, error } = await q().range(from, from + size - 1);
    if (error) throw tr(error);
    out.push(...data);
    if (data.length < size) return out;
    from += size;
  }
}

function sessionOf(s) {
  if (!s?.user) return null;
  return { user: s.user, role: s.user.is_anonymous ? "parent" : "teacher" };
}

function b64ToUint8(b64) {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
}

export const api = {
  mode: "live",
  async getSession() { const { data } = await sb.auth.getSession(); return sessionOf(data.session); },
  onAuthChange(cb) { sb.auth.onAuthStateChange((_e, s) => cb(sessionOf(s))); },
  async signInTeacher(email, password) { const d = ok(await sb.auth.signInWithPassword({ email, password })); return sessionOf(d.session); },
  async signUpTeacher(email, password) {
    const d = ok(await sb.auth.signUp({ email, password, options: { emailRedirectTo: location.origin + location.pathname } }));
    if (!d.session) return { needsConfirm: true };
    return sessionOf(d.session);
  },
  async startParent() { const d = ok(await sb.auth.signInAnonymously()); return sessionOf(d.session); },
  async signOut() { await sb.auth.signOut(); },

  // ---- sınıflar
  async listClasses() { return ok(await sb.from("classes").select("*").order("created_at")); },
  async createClass(name) {
    const c = ok(await sb.from("classes").insert({ name }).select().single());
    ok(await sb.from("skills").insert(DEFAULT_SKILLS.map(([n, p, e], i) => ({ class_id: c.id, name: n, points: p, emoji: e, sort: i }))));
    return c;
  },
  async updateClass(id, patch) { ok(await sb.from("classes").update(patch).eq("id", id)); },
  async deleteClass(id) { ok(await sb.from("classes").delete().eq("id", id)); },

  // ---- öğrenciler
  async listStudents(classId) {
    const r = ok(await sb.from("students").select("*").eq("class_id", classId));
    return r.sort((a, b) => a.display_name.localeCompare(b.display_name, "tr"));
  },
  async addStudents(classId, names) { ok(await sb.from("students").insert(names.map((n) => ({ class_id: classId, display_name: n })))); },
  async renameStudent(id, name) { ok(await sb.from("students").update({ display_name: name }).eq("id", id)); },
  async deleteStudent(id) { ok(await sb.from("students").delete().eq("id", id)); },
  async regenerateCode(id) { return ok(await sb.rpc("regenerate_code", { sid: id })); },
  async studentTotals(classId) {
    const rows = ok(await sb.rpc("student_totals", { cid: classId }));
    return Object.fromEntries(rows.map((r) => [r.student_id, Number(r.total)]));
  },

  // ---- öğrenci fotoğrafları
  async uploadStudentPhoto(studentId, blob) {
    const old = ok(await sb.from("students").select("photo_path").eq("id", studentId).single());
    const path = `${studentId}/${crypto.randomUUID()}.jpg`;
    ok(await sb.storage.from("profil").upload(path, blob, { contentType: "image/jpeg" }));
    const { error } = await sb.rpc("set_student_photo", { sid: studentId, path });
    if (error) { await sb.storage.from("profil").remove([path]); throw tr(error); }
    if (old?.photo_path) await sb.storage.from("profil").remove([old.photo_path]);
  },
  async removeStudentPhoto(studentId) {
    const old = ok(await sb.from("students").select("photo_path").eq("id", studentId).single());
    ok(await sb.rpc("set_student_photo", { sid: studentId, path: null }));
    if (old?.photo_path) await sb.storage.from("profil").remove([old.photo_path]);
  },
  async approvePhoto(studentId) { ok(await sb.rpc("approve_photo", { sid: studentId })); },
  async photoUrls(paths) {
    const list = paths.filter(Boolean);
    if (!list.length) return {};
    const { data } = await sb.storage.from("profil").createSignedUrls(list, 3600);
    return Object.fromEntries((data || []).map((d) => [d.path, d.signedUrl]));
  },

  // ---- beceriler
  async listSkills(classId) { return ok(await sb.from("skills").select("*").eq("class_id", classId).order("sort")); },
  async addSkill(classId, s) {
    const cur = await this.listSkills(classId);
    const sort = Math.max(0, ...cur.map((k) => k.sort)) + 1;
    return ok(await sb.from("skills").insert({ class_id: classId, sort, ...s }).select().single());
  },
  async updateSkill(id, patch) { ok(await sb.from("skills").update(patch).eq("id", id)); },
  async deleteSkill(id) { ok(await sb.from("skills").delete().eq("id", id)); },

  // ---- puanlar
  async givePoints(classId, studentIds, skill, note) {
    const rows = studentIds.map((sid) => ({ class_id: classId, student_id: sid, skill_name: skill.name, emoji: skill.emoji, points: skill.points, note: note || null }));
    return ok(await sb.from("point_events").insert(rows).select());
  },
  async listEvents(classId, sinceISO) {
    return fetchAll(() => {
      let q = sb.from("point_events").select("*").eq("class_id", classId).order("created_at", { ascending: false });
      if (sinceISO) q = q.gte("created_at", sinceISO);
      return q;
    });
  },
  async listStudentEvents(studentId, limit = 50) {
    return ok(await sb.from("point_events").select("*").eq("student_id", studentId).order("created_at", { ascending: false }).limit(limit));
  },
  async deleteEvent(id) { ok(await sb.from("point_events").delete().eq("id", id)); },

  // ---- duyurular
  async listAnnouncements(classId) { return ok(await sb.from("announcements").select("*").eq("class_id", classId).order("created_at", { ascending: false }).limit(100)); },
  async createAnnouncement(classId, body, file) {
    let image_path = null;
    if (file) {
      const blob = await shrinkToBlob(file);
      image_path = `${classId}/${crypto.randomUUID()}.jpg`;
      ok(await sb.storage.from("duyuru").upload(image_path, blob, { contentType: "image/jpeg" }));
    }
    return ok(await sb.from("announcements").insert({ class_id: classId, body, image_path }).select().single());
  },
  async deleteAnnouncement(id) {
    const a = ok(await sb.from("announcements").select("image_path").eq("id", id).single());
    if (a?.image_path) await sb.storage.from("duyuru").remove([a.image_path]);
    ok(await sb.from("announcements").delete().eq("id", id));
  },
  async imageUrl(path) {
    const { data } = await sb.storage.from("duyuru").createSignedUrl(path, 3600);
    return data?.signedUrl || null;
  },

  // ---- ödevler
  async listHomework(classId) { return ok(await sb.from("homework").select("*").eq("class_id", classId).order("created_at", { ascending: false }).limit(100)); },
  async createHomework(classId, h) { return ok(await sb.from("homework").insert({ class_id: classId, ...h }).select().single()); },
  async deleteHomework(id) { ok(await sb.from("homework").delete().eq("id", id)); },
  async listHomeworkStatus(classId) {
    const hw = await this.listHomework(classId);
    if (!hw.length) return [];
    return ok(await sb.from("homework_status").select("*").in("homework_id", hw.map((h) => h.id)));
  },
  async setHomeworkDone(homeworkId, studentId, done) {
    if (done) ok(await sb.from("homework_status").upsert({ homework_id: homeworkId, student_id: studentId }));
    else ok(await sb.from("homework_status").delete().eq("homework_id", homeworkId).eq("student_id", studentId));
  },

  // ---- veli bağlantıları
  async listLinks(classId) {
    const studs = await this.listStudents(classId);
    if (!studs.length) return [];
    return ok(await sb.from("parent_links").select("*").in("student_id", studs.map((s) => s.id)));
  },
  async removeLink(parentId, studentId) { ok(await sb.from("parent_links").delete().eq("parent_id", parentId).eq("student_id", studentId)); },

  // ---- veli
  async claimStudent(code) {
    const { data, error } = await sb.rpc("claim_student", { code, consent: true });
    if (error) throw new Error(/Kod bulunamadı/.test(error.message) ? "Kod bulunamadı. Kodu kontrol edip tekrar deneyin." : error.message);
    return data?.[0];
  },
  async myChildren() {
    const { data: { user } } = await sb.auth.getUser();
    const links = ok(await sb.from("parent_links").select("student_id").eq("parent_id", user.id));
    if (!links.length) return [];
    const studs = ok(await sb.from("students").select("*, classes(*)").in("id", links.map((l) => l.student_id)));
    return studs.map((s) => ({ student: s, klass: s.classes }));
  },
  async leaveChild(studentId) {
    const { data: { user } } = await sb.auth.getUser();
    return this.removeLink(user.id, studentId);
  },
  async childTotal(studentId) { return Number(ok(await sb.rpc("child_total", { sid: studentId })) || 0); },
  async classWeekAverage(studentId) { return Number(ok(await sb.rpc("class_week_average", { sid: studentId })) || 0); },

  // ---- bildirim
  pushSupported() { return "serviceWorker" in navigator && "PushManager" in window; },
  async vapidKey() {
    if (CONFIG.VAPID_PUBLIC_KEY) return CONFIG.VAPID_PUBLIC_KEY;
    const { data, error } = await sb.functions.invoke("bildirim", { method: "GET" });
    if (error || !data?.publicKey) throw new Error("Bildirim ayarı alınamadı, biraz sonra tekrar deneyin.");
    return data.publicKey;
  },
  async subscribePush() {
    if (!this.pushSupported()) throw new Error("Bu cihaz bildirim desteklemiyor. iPhone'da önce Paylaş > Ana Ekrana Ekle ile uygulamayı ekleyin, sonra oradan açın.");
    const perm = await Notification.requestPermission();
    if (perm !== "granted") throw new Error("Bildirim izni verilmedi. Tarayıcı ayarlarından izin verebilirsiniz.");
    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToUint8(await this.vapidKey()) });
    const j = sub.toJSON();
    await sb.from("push_subscriptions").delete().eq("endpoint", j.endpoint);
    ok(await sb.from("push_subscriptions").insert({ endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth }));
    return true;
  },
  async notify(kind, ids) {
    const { data, error } = await sb.functions.invoke("bildirim", { body: { kind, ids } });
    if (error) { console.warn("Bildirim gönderilemedi", error); return { sent: 0, error: true }; }
    return data;
  },
};

async function shrinkToBlob(file, max = 1400) {
  const img = await createImageBitmap(file);
  const r = Math.min(1, max / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = Math.round(img.width * r); c.height = Math.round(img.height * r);
  c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  return new Promise((res) => c.toBlob(res, "image/jpeg", 0.82));
}
