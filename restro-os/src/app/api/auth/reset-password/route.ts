import { NextResponse } from "next/server";
import { createHash } from "crypto";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { db } from "@/lib/db";
import { forgetMembership } from "@/lib/api";
import { rateLimit, clientIp } from "@/lib/rate-limit";

const schema = z.object({
  token: z.string().regex(/^[a-f0-9]{64}$/, "This reset link is not valid"),
  password: z.string().min(8, "Password must be at least 8 characters").max(100),
});

// POST — Email link ke token se naya password
export async function POST(request: Request) {
  try {
    if (!(await rateLimit(`reset:${clientIp(request)}`, 10, 15 * 60_000))) {
      return NextResponse.json({ success: false, error: "Too many attempts. Please try again later." }, { status: 429 });
    }
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ success: false, error: parsed.error.issues[0]?.message }, { status: 400 });

    const tokenHash = createHash("sha256").update(parsed.data.token).digest("hex");
    const row = await db.passwordResetToken.findUnique({ where: { tokenHash } });
    if (!row || row.usedAt || row.expiresAt < new Date()) {
      return NextResponse.json({ success: false, error: "This reset link has expired or was already used. Please request a new one." }, { status: 400 });
    }

    const hash = await bcrypt.hash(parsed.data.password, 12);
    await db.$transaction([
      db.user.update({ where: { id: row.userId }, data: { password: hash, sessionVersion: { increment: 1 } } }),
      db.passwordResetToken.update({ where: { id: row.id }, data: { usedAt: new Date() } }),
      db.passwordResetToken.deleteMany({ where: { userId: row.userId, usedAt: null } }),
    ]);
    forgetMembership(row.userId);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Reset password error:", error);
    return NextResponse.json({ success: false, error: "Something went wrong" }, { status: 500 });
  }
}
