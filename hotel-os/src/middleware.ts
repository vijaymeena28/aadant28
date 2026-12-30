import { NextResponse, type NextRequest } from "next/server";
import { sealData, unsealData } from "iron-session";
import { SESSION_COOKIE, SESSION_RENEW_AFTER_MS, sessionOptions } from "@/lib/session-config";
import { demoBlocked } from "@/lib/demo-block";
import { floodLimit, USER_PER_MINUTE } from "@/lib/flood-limit";

// Safety net — har private page/API pe login check
// (APIs apna role check khud bhi karti hain; ye sirf doosri layer hai)
// basePath (/hotel) ke bina — Next middleware mein pathname "/hotel" hata ke deta hai
// /api/public/ — QR se customer (bina login) booking / status
// /api/cron/ — route khud CRON_SECRET check karta hai
const PUBLIC_API = ["/api/auth/", "/api/public/", "/api/cron/"];

function tooMany() {
  return NextResponse.json(
    { success: false, error: "Too many requests. Please wait a minute and try again." },
    { status: 429, headers: { "Retry-After": "60" } }
  );
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (PUBLIC_API.some((p) => pathname.startsWith(p))) {
    return NextResponse.next();
  }

  let loggedIn = false;
  let userId = "";
  let sessionData: { userId?: string; renewedAt?: number; demo?: object } = {};
  const cookie = request.cookies.get(SESSION_COOKIE)?.value;
  if (cookie) {
    try {
      const data = await unsealData<{ userId?: string; renewedAt?: number; demo?: object }>(cookie, {
        password: sessionOptions.password,
        ttl: sessionOptions.ttl,
      });
      loggedIn = !!data.userId;
      userId = data.userId || "";
      sessionData = data;
    } catch {
      loggedIn = false;
    }
  }

  if (loggedIn) {
    // Ek login se API ki baadh — 429 (pages pe nahi, sirf API pe)
    if (pathname.startsWith("/api/") && !floodLimit(`u:${userId}`, USER_PER_MINUTE)) return tooMany();
    // Common demo account — kuch kaam band (lib/demo-block.ts)
    if (sessionData.demo && demoBlocked(request.method, pathname)) {
      return NextResponse.json({ success: false, error: "This is turned off in the demo account.", code: "DEMO" }, { status: 403 });
    }
    // Dashboard layout ko current page chahiye (subscription page ko block na kare)
    const headers = new Headers(request.headers);
    headers.set("x-pathname", pathname);
    const response = NextResponse.next({ request: { headers } });
    // Login apne aap khatam na ho: page kholne pe (din mein ek baar) cookie ki 1 saal ki ginti dobara shuru.
    // Sirf page pe, API pe nahi — wahan route khud cookie likhta / hatata hai (logout, password, branch).
    // Sirf asli page load (Accept: text/html) — link ke prefetch / andar ke data request pe nahi, warna purani cookie logout ke saath takra sakti hai.
    const isPage = request.method === "GET" && !pathname.startsWith("/api/") && (request.headers.get("accept") || "").includes("text/html");
    if (isPage && Date.now() - (sessionData.renewedAt || 0) > SESSION_RENEW_AFTER_MS) {
      try {
        const sealed = await sealData({ ...sessionData, renewedAt: Date.now() }, { password: sessionOptions.password, ttl: sessionOptions.ttl });
        response.cookies.set(SESSION_COOKIE, sealed, sessionOptions.cookieOptions);
      } catch {}
    }
    return response;
  }

  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ success: false, error: "Not logged in" }, { status: 401 });
  }

  // clone() basePath (/hotel) rakhta hai — seedha new URL("/login") restaurant ke login pe le jaata
  const loginUrl = request.nextUrl.clone();
  loginUrl.pathname = "/login";
  loginUrl.search = "";
  return NextResponse.redirect(loginUrl);
}

export const config = {
  matcher: ["/dashboard/:path*", "/admin/:path*", "/print/:path*", "/change-password", "/api/:path*"],
};
