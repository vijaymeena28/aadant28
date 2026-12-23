import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError } from "@/lib/api";
import { requireAdmin } from "@/lib/admin";
import { logAdmin } from "@/lib/admin-log";
import { sendEmail } from "@/lib/email";
import { seasonEmail, seasonEmailStatus, sendSeasonBatch } from "@/lib/season-email";

export const maxDuration = 60;

// GET — kitne logon ko jaana hai, kitnon ko ja chuka
export async function GET() {
  try {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;
    return NextResponse.json({ success: true, data: await seasonEmailStatus() });
  } catch (error) {
    console.error("Season email status failed:", error);
    return jsonError("Could not load", 500);
  }
}

const schema = z.union([
  z.object({ action: z.literal("test"), to: z.string().trim().toLowerCase().email("Enter a valid email") }),
  z.object({ action: z.literal("batch") }),
]);

// POST { action: "test", to } — offer email ka namuna ek pate pe (kabhi bhi)
// POST { action: "batch" } — agla batch abhi bhejo (sirf offer ke dino mein)
export async function POST(request: Request) {
  try {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError(parsed.error.issues[0]?.message || "Invalid request", 400);

    if (parsed.data.action === "test") {
      const mail = seasonEmail(auth.admin.name || "Owner", null);
      const res = await sendEmail(parsed.data.to, `[Test] ${mail.subject}`, mail.html, mail.text);
      if (!res.sent) return jsonError(res.error || "Could not send", 502);
      await logAdmin(request, auth.admin.id, "SEASON_EMAIL_TEST", "Email", null, { to: parsed.data.to });
      return NextResponse.json({ success: true, data: await seasonEmailStatus() });
    }

    const result = await sendSeasonBatch();
    if (!result.ok) return jsonError(result.error, 409);
    await logAdmin(request, auth.admin.id, "SEASON_EMAIL_BATCH", "Email", null, { sent: result.sent, failed: result.failed, left: result.left });
    return NextResponse.json({ success: true, data: { ...(await seasonEmailStatus()), lastSent: result.sent, lastFailed: result.failed, stopped: result.stopped } });
  } catch (error) {
    console.error("Season email send failed:", error);
    return jsonError("Something went wrong", 500);
  }
}
