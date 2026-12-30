import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { db } from "@/lib/db";
import { forgetMembership } from "@/lib/api";
import { getSession } from "@/lib/auth";
import { rateLimit } from "@/lib/rate-limit";
import { demoOff } from "@/lib/demo";

const schema = z.object({
  currentPassword: z.string().min(1, "Please enter your current password"),
  newPassword: z.string().min(8, "New password must be at least 8 characters").max(100),
});

// POST — Logged-in user apna password badle (purana password zaroori)
export async function POST(request: Request) {
  try {
    const session = await getSession();
    if (!session.userId) return NextResponse.json({ success: false, error: "Not logged in" }, { status: 401 });
    if (session.demo) return demoOff();
    if (!(await rateLimit(`chpw:${session.userId}`, 5, 15 * 60_000))) {
      return NextResponse.json({ success: false, error: "Too many attempts. Please try again later." }, { status: 429 });
    }

    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ success: false, error: parsed.error.issues[0]?.message }, { status: 400 });
    const { currentPassword, newPassword } = parsed.data;

    const user = await db.user.findUnique({ where: { id: session.userId } });
    if (!user || !(await bcrypt.compare(currentPassword, user.password))) {
      return NextResponse.json({ success: false, error: "Current password is incorrect" }, { status: 400 });
    }
    if (currentPassword === newPassword) {
      return NextResponse.json({ success: false, error: "New password must be different from the current one" }, { status: 400 });
    }

    // Baaki sab devices logout — ye device naye version ke saath logged-in rahe
    const updated = await db.user.update({
      where: { id: user.id },
      data: { password: await bcrypt.hash(newPassword, 12), sessionVersion: { increment: 1 } },
    });
    forgetMembership(user.id);
    session.sessionVersion = updated.sessionVersion;
    await session.save();
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Change password error:", error);
    return NextResponse.json({ success: false, error: "Something went wrong" }, { status: 500 });
  }
}
