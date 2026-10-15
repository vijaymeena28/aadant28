// Service worker (billiard-os, scope /billiard/) — browser band ho tab bhi naye order / game table ka notification

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let data = { title: "New Order", body: "", url: "/billiard/dashboard/orders", tag: undefined };
  try {
    data = { ...data, ...event.data.json() };
  } catch {}

  event.waitUntil(
    self.registration.showNotification(data.title, {
      body: data.body,
      icon: "/billiard/logo-icon.png",
      badge: "/billiard/logo-icon.png",
      tag: data.tag,
      renotify: true,
      requireInteraction: true, // jab tak tap na karo, notification screen pe rahe
      vibrate: [400, 150, 400, 150, 400, 150, 800],
      data: { url: data.url },
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || "/billiard/dashboard/orders";

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if (client.url.includes("/billiard/dashboard")) {
          client.navigate(url);
          return client.focus();
        }
      }
      return self.clients.openWindow(url);
    })
  );
});
