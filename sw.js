/* IP CHAT — Service Worker para Web Push */
"use strict";

self.addEventListener("install", event => {
  self.skipWaiting();
});

self.addEventListener("activate", event => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("push", event => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch (_) {
    payload = { title: "IP CHAT", body: event.data ? event.data.text() : "Tienes un mensaje nuevo." };
  }

  const title = payload.title || "IP CHAT";
  const options = {
    body: payload.body || "Tienes un mensaje nuevo.",
    // Cada mensaje usa una etiqueta única para que no reemplace la notificación anterior.
    tag: `ipchat-${Date.now()}-${Math.random().toString(36).slice(2)}`,
    renotify: false,
    data: { url: payload.url || "./" }
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", event => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || "./", self.location.origin).href;
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const client of windows) {
      if ("focus" in client) {
        await client.focus();
        if ("navigate" in client) await client.navigate(target);
        return;
      }
    }
    if (self.clients.openWindow) await self.clients.openWindow(target);
  })());
});
