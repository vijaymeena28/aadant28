import { NextResponse } from "next/server";
import { createHash, randomBytes } from "crypto";
import { z } from "zod";
import { db } from "@/lib/db";
import { rateLimit, clientIp } from "@/lib/rate-limit";
import { emailLayout, sendEmail } from "@/lib/email";
import { BASE_PATH } from "@/lib/base-path";

const TTL_MINUTES = 30;

// POST — Reset link email karo. Hamesha same jawab — kisi ko pata na chale ki email registered hai ya nahi
export async function POST(request: Request) {
  const done = NextResponse.json({
    success: true,
    data: { message: "If an account exists for this email, a reset link has been sent." },
  });
  try {
    const parsed = z.object({ email: z.string().trim().toLowerCase().email() }).safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ success: false, error: "Please enter a valid email" }, { status: 400 });
    }
    const email = parsed.data.email;

    if (!(await rateLimit(`forgot:ip:${clientIp(request)}`, 5, 15 * 60_000)) || !(await rateLimit(`forgot:${email}`, 3, 15 * 60_000))) {
      return NextResponse.json({ success: false, error: "Too many requests. Please try again in 15 minutes." }, { status: 429 });
    }

    const user = await db.user.findUnique({ where: { email } });
    if (!user || !user.isActive) return done;

    // Purane link band, naya token (email mein asli, DB mein sirf hash)
    const token = randomBytes(32).toString("hex");
    await db.$transaction([
      db.passwordResetToken.deleteMany({ where: { userId: user.id, usedAt: null } }),
      db.passwordResetToken.create({
        data: {
          userId: user.id,
          tokenHash: createHash("sha256").update(token).digest("hex"),
          expiresAt: new Date(Date.now() + TTL_MINUTES * 60_000),
        },
      }),
    ]);

    // Live pe link hamesha apni site ka — setting na ho toh bhi request ke address (Host) pe bharosa nahi
    const base =
      process.env.NEXT_PUBLIC_APP_URL ||
      (process.env.VERCEL_ENV === "production" ? "https://www.aadant28.in" : new URL(request.url).origin);
    // Billiard ka reset page aadant28.in/billiard/... pe hai
    const link = `${base}${BASE_PATH}/reset-password?token=${token}`;
    await sendEmail(
      user.email,
      "Reset your password",
      emailLayout(
        "Reset your password",
        `<p>Hi ${user.name},</p>
         <p>We received a request to reset your password. Click the button below to choose a new one. This link works for ${TTL_MINUTES} minutes.</p>
         <p><a href="${link}" style="display:inline-block;background:#1E6FD9;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:bold">Reset password</a></p>
         <p style="color:#5B6B82;font-size:13px">If you did not ask for this, you can ignore this email — your password will not change.</p>`
      ),
      `Hi ${user.name},\n\nReset your password (valid for ${TTL_MINUTES} minutes):\n${link}\n\nIf you did not ask for this, ignore this email.`
    );
    return done;
  } catch (error) {
    console.error("Forgot password error:", error);
    return done;
  }
}
