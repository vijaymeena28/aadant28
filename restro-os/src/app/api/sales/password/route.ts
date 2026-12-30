import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { getTeamSession, saveTeamSession } from "@/lib/team";
import { forgetMembership, jsonError } from "@/lib/api";
import { rateLimit } from "@/lib/rate-limit";
import { requireSales } from "@/lib/sales";

const schema = z.object({
  currentPassword: z.string().min(1, "Please enter your current password"),
  newPassword: z.string().min(8, "New password must be at least 8 characters").max(100),
});

// Sales person apna password badle — admin ka diya temporary password pehli baar mein badalna zaroori
export async function POST(request: Request) {
  try {
    const auth = await requireSales();
    if (auth.error) return auth.error;
    const { agent } = auth;
    if (!(await rateLimit(`chpw:${agent.userId}`, 5, 15 * 60_000))) return jsonError("Too many attempts. Please try again later.", 429);

    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError(parsed.error.issues[0]?.message || "Please check the passwords", 400);
    const { currentPassword, newPassword } = parsed.data;

    const user = await db.user.findUnique({ where: { id: agent.userId } });
    if (!user || !(await bcrypt.compare(currentPassword, user.password))) return jsonError("Current password is incorrect", 400);
    if (currentPassword === newPassword) return jsonError("New password must be different from the current one", 400);

    // Baaki devices logout — ye device naye version ke saath logged-in rahe
    const [updated] = await db.$transaction([
      db.user.update({ where: { id: user.id }, data: { password: await bcrypt.hash(newPassword, 12), sessionVersion: { increment: 1 } } }),
      db.salesAgent.update({ where: { id: agent.id }, data: { mustChangePassword: false } }),
      db.teamMember.updateMany({ where: { userId: user.id }, data: { mustChangePassword: false } }),
    ]);
    forgetMembership(user.id);
    const session = await getSession();
    if (session.userId === user.id) {
      session.sessionVersion = updated.sessionVersion;
      await session.save();
    }
    if ((await getTeamSession()).userId === user.id) await saveTeamSession(updated);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Sales password change failed:", error);
    return jsonError("Something went wrong", 500);
  }
}
