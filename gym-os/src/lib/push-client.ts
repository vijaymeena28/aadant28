"use client";

// Browser side — service worker register + push subscribe (gym-os: /gym/ ke neeche)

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
  const reg = await navigator.serviceWorker.getRegistration("/gym/");
  return reg ? reg.pushManager.getSubscription() : null;
}

// Staff: /gym/api/push. Member (member page "Reminder on"): /gym/api/public/gym/member-push + member link token
export async function enablePush(target: { url: string; extra?: Record<string, string> } = { url: "/gym/api/push" }): Promise<{ ok: boolean; error?: string }> {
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

  const reg = await navigator.serviceWorker.register("/gym/sw.js", { scope: "/gym/" });
  await navigator.serviceWorker.ready;

  const sub =
    (await reg.pushManager.getSubscription()) ||
    (await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey),
    }));

  const res = await fetch(target.url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...sub.toJSON(), ...target.extra }),
  });
  const data = await res.json();
  return data.success ? { ok: true } : { ok: false, error: data.error };
}

export async function disablePush() {
  const sub = await getPushSubscription();
  if (!sub) return;
  await fetch("/gym/api/push", {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ endpoint: sub.endpoint }),
  }).catch(() => {});
  await sub.unsubscribe();
}

export const enableMemberPush = (token: string) => enablePush({ url: "/gym/api/public/gym/member-push", extra: { t: token } });

export async function disableMemberPush(token: string) {
  const sub = await getPushSubscription();
  if (!sub) return;
  await fetch("/gym/api/public/gym/member-push", {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ t: token, endpoint: sub.endpoint }),
  }).catch(() => {});
}
