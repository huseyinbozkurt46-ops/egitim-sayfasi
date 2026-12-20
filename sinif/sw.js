// Parlak Sınıf service worker: çevrimdışı açılış ve anlık bildirimler
const CACHE = "parlak-sinif-v1";
const ASSETS = ["./", "index.html", "app.css", "js/app.js", "js/config.js", "js/defaults.js", "js/api-local.js", "js/api-supabase.js", "js/moderation.js", "manifest.webmanifest", "icons/icon-192.png", "icons/icon-512.png", "veli-aydinlatma.html"];  // model ve tf.min.js ilk fotoğraf kontrolünde önbelleğe alınır

self.addEventListener("install", (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting())); });
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  // Önce ağ, olmazsa önbellek (güncel sürüm hep öncelikli)
  e.respondWith(fetch(e.request).then((r) => { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); return r; }).catch(() => caches.match(e.request)));
});

self.addEventListener("push", (e) => {
  let d = {};
  try { d = e.data.json(); } catch { d = { title: "Parlak Sınıf", body: e.data ? e.data.text() : "" }; }
  e.waitUntil((async () => {
    let body = d.body || "";
    let title = d.title || "Parlak Sınıf";
    // Aynı çocuğa 10 dakika içinde gelen puan bildirimlerini tek bildirimde birleştir
    if (d.tag && d.tag.startsWith("puan-")) {
      const old = await self.registration.getNotifications({ tag: d.tag });
      const prev = old.find((n) => n.data && Date.now() - n.data.at < 10 * 60e3);
      if (prev) {
        const count = (prev.data.count || 1) + 1;
        body = (body + " • " + prev.body).slice(0, 220);
        title = title.replace(/ puan kazandı$|: geliştirilmeli$/, "") + ` · ${count} yeni puan`;
        old.forEach((n) => n.close());
        return self.registration.showNotification(title, { body, tag: d.tag, icon: "icons/icon-192.png", badge: "icons/badge-96.png", data: { url: d.url || "./", at: Date.now(), count }, renotify: true });
      }
    }
    return self.registration.showNotification(title, { body, tag: d.tag, icon: "icons/icon-192.png", badge: "icons/badge-96.png", data: { url: d.url || "./", at: Date.now(), count: 1 }, renotify: !!d.tag });
  })());
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const target = new URL(e.notification.data?.url || "./", self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((cs) => {
    for (const c of cs) if (c.url.startsWith(self.registration.scope)) { c.focus(); return c.navigate(target); }
    return self.clients.openWindow(target);
  }));
});
