const C = "dawaya-v11";
const F = ["./", "index.html", "styles.css", "app.js", "manifest.webmanifest", "icon.svg", "icon-192.png", "icon-512.png"];

addEventListener("install", e => {
  self.skipWaiting();
  e.waitUntil(caches.open(C).then(c => c.addAll(F)));
});

addEventListener("activate", e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== C).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

addEventListener("fetch", e => {
  if (e.request.method !== "GET" || e.request.url.includes("/api/")) return;
  e.respondWith(
    fetch(e.request)
      .then(r => {
        if (r && r.ok) {
          const x = r.clone();
          caches.open(C).then(c => c.put(e.request, x));
        }
        return r;
      })
      .catch(() => caches.match(e.request))
  );
});

// استقبال إشعارات Web Push حتى لو الصفحة مقفولة.
addEventListener("push", e => {
  let data = {};
  try {
    data = e.data ? e.data.json() : {};
  } catch {
    data = { title: "دوايا ومواعيدي", body: e.data ? e.data.text() : "حان وقت جرعتك" };
  }
  const title = data.title || "دوايا ومواعيدي";
  const options = {
    body: data.body || "حان وقت جرعتك",
    icon: "icon-192.png",
    badge: "icon-192.png",
    tag: "dawaya-reminder",
    renotify: true,
    requireInteraction: true,
    vibrate: [500, 200, 500],
    dir: "rtl",
    lang: "ar",
    data: { url: data.url?.startsWith("/") && !data.url.startsWith("//") ? data.url : "/" }
  };
  e.waitUntil(self.registration.showNotification(title, options));
});

// لما المستخدم يدوس على التنبيه، نفتح التطبيق (أو نركز الصفحة اللي مفتوحة).
addEventListener("notificationclick", e => {
  e.notification.close();
  const rawUrl = e.notification.data?.url || "/"; const targetUrl = rawUrl.startsWith("/") && !rawUrl.startsWith("//") ? rawUrl : "/";
  e.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then(list => {
      for (const c of list) { if ("focus" in c) return c.focus(); }
      if (clients.openWindow) return clients.openWindow(targetUrl);
    })
  );
});
