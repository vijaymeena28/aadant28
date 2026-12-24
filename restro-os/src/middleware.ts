import { NextResponse, type NextRequest } from "next/server";
import { unsealData } from "iron-session";
import { SESSION_COOKIE, sessionOptions } from "@/lib/session-config";
import { floodLimit, PUBLIC_PER_MINUTE, USER_PER_MINUTE } from "@/lib/flood-limit";
import { shortSiteName } from "@/lib/site-routes";

// Safety net — har private page/API pe login check
// (APIs apna role check khud bhi karti hain; ye sirf doosri layer hai)
// Webhooks Razorpay se aate hain — unki signature route khud verify karta hai
// Cron Vercel se aata hai — route khud CRON_SECRET check karta hai
const PUBLIC_API = ["/api/auth/", "/api/public/", "/api/webhooks/", "/api/cron/"];

function tooMany() {
  return NextResponse.json(
    { success: false, error: "Too many requests. Please wait a minute and try again." },
    { status: 429, headers: { "Retry-After": "60" } }
  );
}

// ── Business ki website ka chhota pata: aadant28.in/<name> ──
// Site restaurant ki ho toh isi app ka /site/<name> page, hotel ki ho toh /hotel/site/<name> (next.config rewrite → hotel-os).
// Browser mein pata chhota hi rehta hai. Edge pe database nahi, isliye kis ki site hai woh /api/public/site-kind se (yahan thodi der yaad).
const KIND_PATH = "/api/public/site-kind";
type SiteKind = "HOTEL" | "RESTAURANT" | null;
const kindCache = new Map<string, { kind: SiteKind; until: number }>();

async function siteKind(name: string, request: NextRequest): Promise<SiteKind | "busy"> {
  const hit = kindCache.get(name);
  if (hit && hit.until > Date.now()) return hit.kind;
  // Anjaan naamon ki baadh (har naya naam = ek database sawaal) — ek IP se ek minute mein itne hi
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0].trim();
  if (ip && !floodLimit(`site:${ip}`, 120)) return "busy";
  try {
    const res = await fetch(new URL(`${KIND_PATH}?name=${name}`, request.url));
    if (!res.ok) return null;
    const kind = ((await res.json()) as { kind?: SiteKind }).kind ?? null;
    if (kindCache.size > 5000) kindCache.clear();
    kindCache.set(name, { kind, until: Date.now() + (kind ? 60_000 : 15_000) });
    return kind;
  } catch {
    return null;
  }
}

// Ye raaste pehle se login maangte the (neeche config.matcher) — baaki matcher wale ek-hisse ke raaste site ke liye aate hain
const PROTECTED = /^\/(dashboard|admin|print|api)(\/|$)|^\/change-password$/;

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (!PROTECTED.test(pathname)) {
    const name = shortSiteName(pathname);
    if (!name) return NextResponse.next();
    const kind = await siteKind(name, request);
    if (kind === "busy") return tooMany();
    if (!kind) return NextResponse.next();
    const url = request.nextUrl.clone();
    url.pathname = kind === "HOTEL" ? `/hotel/site/${name}` : `/site/${name}`;
    return NextResponse.rewrite(url);
  }

  if (PUBLIC_API.some((p) => pathname.startsWith(p))) {
    // Guest / login APIs — ek IP se baadh aaye toh roko. Webhook (Razorpay) aur cron ke apne secret hain, unpe ginti nahi.
    // site-kind ko middleware khud bulata hai (upar) — uski ginti wahin asli IP pe ho chuki.
    if (!pathname.startsWith("/api/webhooks/") && !pathname.startsWith("/api/cron/") && pathname !== KIND_PATH) {
      const ip = request.headers.get("x-forwarded-for")?.split(",")[0].trim();
      if (ip && !floodLimit(`ip:${ip}`, PUBLIC_PER_MINUTE)) return tooMany();
    }
    return NextResponse.next();
  }

  let loggedIn = false;
  let userId = "";
  const cookie = request.cookies.get(SESSION_COOKIE)?.value;
  if (cookie) {
    try {
      const data = await unsealData<{ userId?: string }>(cookie, {
        password: sessionOptions.password,
      });
      loggedIn = !!data.userId;
      userId = data.userId || "";
    } catch {
      loggedIn = false;
    }
  }

  if (loggedIn) {
    // Ek login se API ki baadh — 429 (pages pe nahi, sirf API pe)
    if (pathname.startsWith("/api/") && !floodLimit(`u:${userId}`, USER_PER_MINUTE)) return tooMany();
    // Dashboard layout ko current page chahiye (subscription page ko block na kare)
    const headers = new Headers(request.headers);
    headers.set("x-pathname", pathname);
    return NextResponse.next({ request: { headers } });
  }

  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ success: false, error: "Not logged in" }, { status: 401 });
  }

  const loginUrl = new URL("/login", request.url);
  return NextResponse.redirect(loginUrl);
}

export const config = {
  matcher: [
    "/dashboard/:path*", "/admin/:path*", "/print/:path*", "/change-password", "/api/:path*",
    // Website ka chhota pata (aadant28.in/<name>) — sirf ek hissa, chhote akshar / ank / "-" (file jaise favicon.ico nahi)
    "/:name([a-z0-9][a-z0-9-]{1,38}[a-z0-9])",
  ],
};
