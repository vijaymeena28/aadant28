import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError } from "@/lib/api";
import { adminCodeVerified, getAdminCandidate } from "@/lib/admin";
import { ADMIN_OK_MS, adminCodeOn, checkAdminCode, emailAdminCode, maskEmail, newAdminCode } from "@/lib/admin-code";
import { emailConfigured } from "@/lib/email";
import { logAdmin } from "@/lib/admin-log";
import { rateLimit } from "@/lib/rate-limit";

// Admin panel ka email code — "send": admin ke email pe code; "verify": code sahi → is browser mein 12 ghante panel khula.
// Sirf wahi user jo admin hai aur password se login hai (requireAdmin nahi — woh khud code maangta hai).
const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("send") }),
  z.object({ action: z.literal("verify"), code: z.string().max(20), token: z.string().max(300) }),
]);

export async function POST(request: Request) {
  try {
    const c = await getAdminCandidate();
    if (!c) return jsonError("Admin access only", 403);
    const { user, session } = c;
    if (!adminCodeOn() || adminCodeVerified(session, user)) {
      return NextResponse.json({ success: true, data: { open: true } });
    }

    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError("Please try again", 400);
    const body = parsed.data;

    if (body.action === "send") {
      if (!(await rateLimit(`admin-code-send:${user.id}`, 5, 60 * 60_000))) {
        return jsonError("Too many codes sent. Please wait an hour and try again.", 429);
      }
      const { code, token } = newAdminCode(user.id, user.email);
      const sent = await emailAdminCode(user.email, user.name, code);
      // Laptop (email set nahi) — code server log mein chhapta hai; live pe email na jaaye toh saaf batao
      if (!sent.sent && emailConfigured()) {
        console.error("Admin code email failed:", sent.error);
        return jsonError(
          "We could not send the code. Please try again in a minute. If email is not working, set ADMIN_EMAIL_CODE=off in Vercel (project aadant28) and redeploy.",
          502
        );
      }
      return NextResponse.json({ success: true, data: { token, email: maskEmail(user.email) } });
    }

    const error = await checkAdminCode(user.id, user.email, body.code, body.token);
    if (error) {
      await logAdmin(request, user.id, "CODE_WRONG", "admin", user.id);
      return jsonError(error, 400);
    }
    session.adminOk = { u: user.id, v: user.sessionVersion, until: Date.now() + ADMIN_OK_MS };
    await session.save();
    await logAdmin(request, user.id, "CODE_OK", "admin", user.id);
    return NextResponse.json({ success: true, data: { open: true } });
  } catch (error) {
    console.error("Admin code error:", error);
    return jsonError("Something went wrong. Please try again.", 500);
  }
}
