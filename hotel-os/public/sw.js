// Service worker (hotel-os, scope /hotel/) — browser band ho tab bhi notification: roz ka report, nayi booking request, room service

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let data = { title: "AADANT28 Hotel", body: "", url: "/hotel/dashboard", tag: undefined };
  try {
    data = { ...data, ...event.data.json() };
  } catch {}

  event.waitUntil(
    self.registration.showNotification(data.title, {
      body: data.body,
      icon: "/hotel/logo-icon.png",
      badge: "/hotel/logo-icon.png",
      tag: data.tag,
      renotify: true,
      vibrate: [400, 150, 400],
      data: { url: data.url },
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || "/hotel/dashboard";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if (client.url.includes("/hotel/dashboard")) {
          client.navigate(url);
          return client.focus();
        }
      }
      return self.clients.openWindow(url);
    })
  );
});
