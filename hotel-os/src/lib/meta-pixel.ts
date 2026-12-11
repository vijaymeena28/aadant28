// SHARED (sab apps) — Meta (Facebook) Pixel: ads se kaun aaya, kisne register / payment kiya.
// Sirf public pages + register + plan kharidne pe chalta hai (components/meta-pixel) — dashboard ka data Meta ko nahi jaata.
// Vercel env: NEXT_PUBLIC_META_PIXEL_ID (khali = pixel band)
export const META_PIXEL_ID = process.env.NEXT_PUBLIC_META_PIXEL_ID || "";

// DPDP — Pixel sirf visitor ki ijaazat ke baad (neeche ki patti: Accept / No thanks). Pasand 6 mahine yaad.
// localStorage poore domain (www.aadant28.in) pe ek — chaaron app ek hi jagah ki pasand padhte hain
const CONSENT_KEY = "a28_cookie_consent";
const CONSENT_DAYS = 180;
export type PixelConsent = "yes" | "no";

export function pixelConsent(): PixelConsent | null {
  try {
    const v = JSON.parse(localStorage.getItem(CONSENT_KEY) || "null") as { v?: unknown; at?: unknown } | null;
    if (!v || (v.v !== "yes" && v.v !== "no") || typeof v.at !== "number") return null;
    if (Date.now() - v.at > CONSENT_DAYS * 86_400_000) return null;
    return v.v;
  } catch {
    return null;
  }
}

export function setPixelConsent(v: PixelConsent | null) {
  try {
    if (v) localStorage.setItem(CONSENT_KEY, JSON.stringify({ v, at: Date.now() }));
    else localStorage.removeItem(CONSENT_KEY);
  } catch {}
}

type Fbq = ((...args: unknown[]) => void) & {
  callMethod?: (...args: unknown[]) => void;
  queue: unknown[];
  push: unknown;
  loaded: boolean;
  version: string;
};
type PixelWindow = { fbq?: Fbq; _fbq?: Fbq };

// fbevents.js (bhaari, ~260 KB) page khulte hi nahi — visitor ke pehle scroll / tap / key pe, ya itni der baad (jo pehle ho).
// Page jaldi dikhe (PageSpeed); tab tak ke events queue mein rehte hain aur script aate hi chale jaate hain
const SCRIPT_WAIT_MS = 6000;
const WAKE_EVENTS = ["scroll", "pointerdown", "touchstart", "keydown"] as const;

function loadScriptWhenIdle() {
  let done = false;
  const inject = () => {
    if (done) return;
    done = true;
    clearTimeout(timer);
    WAKE_EVENTS.forEach((e) => window.removeEventListener(e, inject));
    const s = document.createElement("script");
    s.async = true;
    s.src = "https://connect.facebook.net/en_US/fbevents.js";
    document.head.appendChild(s);
  };
  const timer = setTimeout(inject, SCRIPT_WAIT_MS);
  WAKE_EVENTS.forEach((e) => window.addEventListener(e, inject, { passive: true }));
}

// Meta ka base code — ek hi baar; script aane tak events queue mein rehte hain
export function loadMetaPixel() {
  const w = window as unknown as PixelWindow;
  if (!META_PIXEL_ID || w.fbq || pixelConsent() !== "yes") return;
  const fbq = function (...args: unknown[]) {
    if (fbq.callMethod) fbq.callMethod.call(fbq, ...args);
    else fbq.queue.push(args);
  } as Fbq;
  fbq.push = fbq;
  fbq.loaded = true;
  fbq.version = "2.0";
  fbq.queue = [];
  w.fbq = fbq;
  w._fbq = fbq;
  loadScriptWhenIdle();
  // autoConfig band — Meta khud se button / form ka text na uthaye
  fbq("set", "autoConfig", false, META_PIXEL_ID);
  fbq("init", META_PIXEL_ID);
}

// Event bhejo (PageView, Lead, CompleteRegistration, Purchase...) — pixel load nahi hai toh kuch nahi
export function trackPixel(event: string, params?: Record<string, unknown>) {
  if (typeof window === "undefined") return;
  const fbq = (window as unknown as PixelWindow).fbq;
  if (fbq && pixelConsent() === "yes") fbq("track", event, params);
}

// Ad se aaye visitor ka source (utm_source / utm_campaign, ya fbclid = Facebook) — cookie mein 30 din.
// Cookie poore domain pe (path /) — restaurant site pe aaya aur hotel app mein register kare tab bhi milta hai
export const SOURCE_COOKIE = "a28_src";

export function rememberAdSource() {
  const q = new URLSearchParams(window.location.search);
  const source = q.get("utm_source") || (q.get("fbclid") ? "facebook" : "");
  if (!source) return;
  const value = encodeURIComponent(JSON.stringify({ s: source.slice(0, 60), c: (q.get("utm_campaign") || "").slice(0, 80) }));
  document.cookie = `${SOURCE_COOKIE}=${value}; path=/; max-age=${30 * 24 * 60 * 60}; samesite=lax`;
}

// Register API — cookie padh ke account pe save; kharab / bina cookie = null
export function parseAdSource(raw: string | undefined): { source: string | null; campaign: string | null } {
  try {
    const v = JSON.parse(decodeURIComponent(raw || "")) as { s?: unknown; c?: unknown };
    const clean = (x: unknown, max: number) => (typeof x === "string" ? x.replace(/[^\w .+\-|/]/g, "").trim().slice(0, max) || null : null);
    return { source: clean(v.s, 60), campaign: clean(v.c, 80) };
  } catch {
    return { source: null, campaign: null };
  }
}
