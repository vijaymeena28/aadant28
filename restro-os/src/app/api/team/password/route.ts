import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { forgetMembership, jsonError } from "@/lib/api";
import { rateLimit } from "@/lib/rate-limit";
import { requireTeam, saveTeamSession } from "@/lib/team";

const schema = z.object({
  currentPassword: z.string().min(1, "Please enter your current password"),
  newPassword: z.string().min(8, "New password must be at least 8 characters").max(100),
});

// Team member apna password banaye — admin ka diya temporary password pehli baar mein badalna zaroori
export async function POST(request: Request) {
  try {
    const auth = await requireTeam();
    if (auth.error) return auth.error;
    const { user } = auth;
    if (!(await rateLimit(`chpw:${user.id}`, 5, 15 * 60_000))) return jsonError("Too many attempts. Please try again later.", 429);
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError(parsed.error.issues[0]?.message || "Please check the passwords", 400);
    const { currentPassword, newPassword } = parsed.data;

    const row = await db.user.findUnique({ where: { id: user.id }, select: { password: true } });
    if (!row || !(await bcrypt.compare(currentPassword, row.password))) return jsonError("Current password is incorrect", 400);
    if (currentPassword === newPassword) return jsonError("New password must be different from the current one", 400);

    const [updated] = await db.$transaction([
      db.user.update({ where: { id: user.id }, data: { password: await bcrypt.hash(newPassword, 12), sessionVersion: { increment: 1 } } }),
      db.teamMember.updateMany({ where: { userId: user.id }, data: { mustChangePassword: false } }),
      db.salesAgent.updateMany({ where: { userId: user.id }, data: { mustChangePassword: false } }),
    ]);
    forgetMembership(user.id);
    // Baaki devices logout — ye device chalta rahe
    await saveTeamSession(updated);
    const session = await getSession();
    if (session.userId === user.id && !session.demo) {
      session.sessionVersion = updated.sessionVersion;
      await session.save();
    }
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Team password change failed:", error);
    return jsonError("Something went wrong", 500);
  }
}
