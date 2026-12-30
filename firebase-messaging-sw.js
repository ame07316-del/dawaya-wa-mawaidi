// Service Worker لاستقبال إشعارات Firebase Cloud Messaging (FCM) في الخلفية.
importScripts("https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/10.14.1/firebase-messaging-compat.js");

(function initFirebaseMessaging() {
  try {
    const params = new URL(self.location.href).searchParams;
    const apiKey = params.get("apiKey");
    const projectId = params.get("projectId");
    const messagingSenderId = params.get("messagingSenderId");
    const appId = params.get("appId");
    const authDomain = params.get("authDomain") || (projectId ? `${projectId}.firebaseapp.com` : "");

    if (!apiKey || !projectId || !messagingSenderId || !appId) return;

    if (!firebase.apps.length) {
      firebase.initializeApp({ apiKey, authDomain, projectId, messagingSenderId, appId });
    }

    const messaging = firebase.messaging();
    messaging.onBackgroundMessage(payload => {
      const notif = payload?.notification || {};
      const data = payload?.data || {};
      const title = notif.title || data.title || "دوايا ومواعيدي";
      const body = notif.body || data.body || "حان وقت جرعتك";
      const url = data.url?.startsWith("/") && !data.url.startsWith("//") ? data.url : "/";

      return self.registration.showNotification(title, {
        body,
        icon: "/icon-192.png",
        badge: "/icon-192.png",
        tag: "dawaya-reminder",
        renotify: true,
    requireInteraction: true,
    vibrate: [500, 200, 500],
        dir: "rtl",
        lang: "ar",
        data: { url }
      });
    });
  } catch {
    // تجاهل أخطاء التهيئة لو الإعدادات غير مكتملة
  }
})();

self.addEventListener("notificationclick", e => {
  e.notification.close();
  const rawUrl = e.notification.data?.url || "/"; const targetUrl = rawUrl.startsWith("/") && !rawUrl.startsWith("//") ? rawUrl : "/";
  e.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then(list => {
      for (const c of list) {
        if ("focus" in c) return c.focus();
      }
      if (clients.openWindow) return clients.openWindow(targetUrl);
    })
  );
});
