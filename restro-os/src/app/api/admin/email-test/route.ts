import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError } from "@/lib/api";
import { requireAdmin } from "@/lib/admin";
import { logAdmin } from "@/lib/admin-log";
import { BUSINESS } from "@/lib/business";
import { emailConfigured, emailFrom, emailLayout, sendEmail } from "@/lib/email";

// GET — email setting ka haal (key ki value kabhi nahi bhejte)
export async function GET() {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;
  return NextResponse.json({
    success: true,
    data: {
      configured: emailConfigured(),
      hasKey: !!process.env.RESEND_API_KEY?.trim(),
      from: emailFrom() || null,
      replyTo: BUSINESS.email,
    },
  });
}

// POST { to } — test email bhejo; fail ho toh Resend ki asli galti wapas
export async function POST(request: Request) {
  try {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;
    const parsed = z.object({ to: z.string().trim().toLowerCase().email("Enter a valid email") }).safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError(parsed.error.issues[0]?.message || "Enter a valid email", 400);
    const result = await sendEmail(
      parsed.data.to,
      "AADANT28 test email",
      emailLayout("Test email", "<p>Email sending works. Password reset and Contact Us emails will now be delivered.</p>"),
      "Email sending works. Password reset and Contact Us emails will now be delivered."
    );
    if (!result.sent) return jsonError(result.error || "Could not send", 502);
    await logAdmin(request, auth.admin.id, "EMAIL_TEST", "Email", null, { to: parsed.data.to });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Email test error:", error);
    return jsonError("Something went wrong", 500);
  }
}
