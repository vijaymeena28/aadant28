import { NextResponse, type NextRequest } from "next/server";
import { unsealData } from "iron-session";
import { SESSION_COOKIE, sessionOptions } from "@/lib/session-config";
import { floodLimit, PUBLIC_PER_MINUTE, USER_PER_MINUTE } from "@/lib/flood-limit";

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

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (PUBLIC_API.some((p) => pathname.startsWith(p))) {
    // Guest / login APIs — ek IP se baadh aaye toh roko. Webhook (Razorpay) aur cron ke apne secret hain, unpe ginti nahi.
    if (!pathname.startsWith("/api/webhooks/") && !pathname.startsWith("/api/cron/")) {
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
  matcher: ["/dashboard/:path*", "/admin/:path*", "/print/:path*", "/change-password", "/api/:path*"],
};
