// Service worker — browser band ho tab bhi naye order ka notification dikhata hai,
// aur net na ho tab bhi dashboard khule (offline billing): pages ki pichli copy + app files.

const PAGES = "restroos-pages-v1";
const STATIC = "restroos-static-v1";
const DEV = ["localhost", "127.0.0.1"].includes(self.location.hostname);

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) =>
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("restroos-") && k !== PAGES && k !== STATIC).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  )
);

// Next.js page do tarah aata hai — poora HTML, ya page badalne pe "RSC" data (?_rsc=... har baar alag).
// Copy ka naam ek jaisa rakho taaki offline mein mil jaaye.
function pageKey(request, url) {
  const rsc = request.headers.get("RSC") === "1";
  return `${url.origin}${url.pathname}${rsc ? "?__rsc=1" : ""}`;
}

const OFFLINE_HTML = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Offline</title>
<style>body{font-family:system-ui,sans-serif;background:#F6FAFF;margin:0;display:flex;min-height:100vh;align-items:center;justify-content:center;padding:16px}
div{background:#fff;border:1px solid #D5E7FB;border-radius:16px;padding:28px;max-width:360px;text-align:center}a{display:inline-block;margin-top:16px;background:#1E6FD9;color:#fff;padding:12px 20px;border-radius:10px;text-decoration:none;font-weight:600}</style></head>
<body><div><h1 style="font-size:20px">No internet</h1><p>This page was not saved on this device. You can still take orders offline.</p><a href="/dashboard/orders/new">Open New Order</a></div></body></html>`;

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  // Sirf apni site; hotel / billiard (/hotel, /billiard) aur API ko haath nahi
  if (url.origin !== self.location.origin) return;

  // App ki files (naam mein hash — kabhi nahi badalti): pehle copy, warna net.
  // Laptop (next dev) pe naam mein hash nahi — wahan pehle net, copy sirf offline ke liye.
  if (url.pathname.startsWith("/_next/static/") && DEV) {
    event.respondWith(
      fetch(request)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(STATIC).then((cache) => cache.put(request, copy));
          }
          return res;
        })
        .catch(() => caches.open(STATIC).then((cache) => cache.match(request)).then((hit) => hit || Response.error()))
    );
    return;
  }
  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(
      caches.open(STATIC).then((cache) =>
        cache.match(request).then(
          (hit) =>
            hit ||
            fetch(request).then((res) => {
              if (res.ok) cache.put(request, res.clone());
              return res;
            })
        )
      )
    );
    return;
  }

  // Dashboard pages: pehle net (hamesha taaza), net na ho toh pichli copy
  if (url.pathname === "/dashboard" || url.pathname.startsWith("/dashboard/")) {
    const prefetch = request.headers.get("Next-Router-Prefetch");
    const key = pageKey(request, url);
    event.respondWith(
      fetch(request)
        .then((res) => {
          // Login pe bheja (redirect) / error — copy mat banao
          if (res.ok && !res.redirected && !prefetch) {
            const copy = res.clone();
            caches.open(PAGES).then((cache) => cache.put(key, copy));
          }
          return res;
        })
        .catch(() =>
          caches.open(PAGES).then((cache) =>
            cache.match(key).then((hit) => {
              if (hit) return hit;
              if (request.mode === "navigate") return new Response(OFFLINE_HTML, { headers: { "Content-Type": "text/html; charset=utf-8" } });
              return Response.error();
            })
          )
        )
    );
  }
});

self.addEventListener("push", (event) => {
  let data = { title: "New Order", body: "", url: "/dashboard/orders", tag: undefined };
  try {
    data = { ...data, ...event.data.json() };
  } catch {}

  event.waitUntil(
    self.registration.showNotification(data.title, {
      body: data.body,
      icon: "/logo-icon.png",
      badge: "/logo-icon.png",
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
  const url = (event.notification.data && event.notification.data.url) || "/dashboard/orders";

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if (client.url.includes("/dashboard")) {
          client.navigate(url);
          return client.focus();
        }
      }
      return self.clients.openWindow(url);
    })
  );
});
