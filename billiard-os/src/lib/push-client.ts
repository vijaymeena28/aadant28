"use client";

// Browser side — service worker register + push subscribe (billiard-os: /billiard/ ke neeche)

function urlBase64ToUint8Array(base64: string) {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

export function pushSupported() {
  return (
    typeof window !== "undefined" &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
}

// iPhone pe push sirf tab chalta hai jab site "Add to Home Screen" se app ki tarah khuli ho
export function isIosNotInstalled() {
  if (typeof window === "undefined") return false;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const standalone =
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as unknown as { standalone?: boolean }).standalone === true;
  return ios && !standalone;
}

export async function getPushSubscription() {
  if (!pushSupported()) return null;
  const reg = await navigator.serviceWorker.getRegistration("/billiard/");
  return reg ? reg.pushManager.getSubscription() : null;
}

export async function enablePush(): Promise<{ ok: boolean; error?: string }> {
  if (isIosNotInstalled()) {
    return {
      ok: false,
      error: "On iPhone: in Safari tap Share → 'Add to Home Screen', then open the app from your home screen and turn this on.",
    };
  }
  if (!pushSupported()) return { ok: false, error: "This browser does not support notifications" };

  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  if (!publicKey) return { ok: false, error: "Push notifications are not configured on the server" };

  const permission = await Notification.requestPermission();
  if (permission !== "granted") {
    return { ok: false, error: "Notification permission was denied. Please allow it in your browser settings." };
  }

  const reg = await navigator.serviceWorker.register("/billiard/sw.js", { scope: "/billiard/" });
  await navigator.serviceWorker.ready;

  const sub =
    (await reg.pushManager.getSubscription()) ||
    (await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey),
    }));

  const res = await fetch("/billiard/api/push", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(sub.toJSON()),
  });
  const data = await res.json();
  return data.success ? { ok: true } : { ok: false, error: data.error };
}

export async function disablePush() {
  const sub = await getPushSubscription();
  if (!sub) return;
  await fetch("/billiard/api/push", {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ endpoint: sub.endpoint }),
  }).catch(() => {});
  await sub.unsubscribe();
}
