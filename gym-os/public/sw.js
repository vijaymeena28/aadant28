// Service worker (gym-os, scope /gym/) — browser band ho tab bhi notification.
// Owner/staff: zor se (jab tak tap na karo). Member (renewal reminder, quiet: true): normal notification, tap pe member page.

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let data = { title: "AADANT28 Gym", body: "", url: "/gym/dashboard", tag: undefined, quiet: false };
  try {
    data = { ...data, ...event.data.json() };
  } catch {}

  event.waitUntil(
    self.registration.showNotification(data.title, {
      body: data.body,
      icon: "/gym/logo-icon.png",
      badge: "/gym/logo-icon.png",
      tag: data.tag,
      renotify: !data.quiet,
      requireInteraction: !data.quiet, // staff: jab tak tap na karo, notification screen pe rahe
      vibrate: data.quiet ? [200, 100, 200] : [400, 150, 400, 150, 400, 150, 800],
      data: { url: data.url },
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || "/gym/dashboard";

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        // Dashboard ka link → khula dashboard tab; member page → naya / wahi member tab
        if (url.includes("/gym/dashboard") ? client.url.includes("/gym/dashboard") : client.url.includes(url)) {
          client.navigate(url);
          return client.focus();
        }
      }
      return self.clients.openWindow(url);
    })
  );
});
