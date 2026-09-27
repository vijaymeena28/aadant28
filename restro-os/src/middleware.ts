import { NextResponse, type NextRequest } from "next/server";
import { unsealData } from "iron-session";
import { SESSION_COOKIE, sessionOptions } from "@/lib/session-config";

// Safety net — har private page/API pe login check
// (APIs apna role check khud bhi karti hain; ye sirf doosri layer hai)
const PUBLIC_API = ["/api/auth/", "/api/public/"];

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (PUBLIC_API.some((p) => pathname.startsWith(p))) {
    return NextResponse.next();
  }

  let loggedIn = false;
  const cookie = request.cookies.get(SESSION_COOKIE)?.value;
  if (cookie) {
    try {
      const data = await unsealData<{ userId?: string }>(cookie, {
        password: sessionOptions.password,
      });
      loggedIn = !!data.userId;
    } catch {
      loggedIn = false;
    }
  }

  if (loggedIn) return NextResponse.next();

  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ success: false, error: "Not logged in" }, { status: 401 });
  }

  const loginUrl = new URL("/login", request.url);
  return NextResponse.redirect(loginUrl);
}

export const config = {
  matcher: ["/dashboard/:path*", "/print/:path*", "/api/:path*"],
};
