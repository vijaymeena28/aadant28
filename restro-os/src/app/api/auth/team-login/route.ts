import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { db } from "@/lib/db";
import { jsonError } from "@/lib/api";
import { teamUser } from "@/lib/demo";
import { saveTeamSession } from "@/lib/team";
import { clientIp, loginLocked, noteLoginFail, rateLimit } from "@/lib/rate-limit";

const schema = z.object({
  email: z.string().trim().toLowerCase().min(1).max(200),
  password: z.string().min(1).max(200),
});

// Team login (aadant28.in/team/login) — sirf AADANT28 team: admin, team member, sales partner.
// Bot ki rok wahi jo aam login ki (dono ki ginti ek saath).
export async function POST(request: Request) {
  try {
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError("Please enter your email and password", 400);
    const { email, password } = parsed.data;
    const ip = clientIp(request);
    if (!(await rateLimit(`login:ip:${ip}`, 20, 15 * 60_000)) || (await loginLocked(email, ip))) {
      return jsonError("Too many login attempts. Please wait 15 minutes and try again.", 429);
    }

    const user = await db.user.findUnique({ where: { email }, select: { id: true, password: true, sessionVersion: true } });
    if (!user || !(await bcrypt.compare(password, user.password))) {
      await noteLoginFail(email, ip);
      return jsonError("Invalid email or password", 401);
    }
    const team = await teamUser(user.id, user.sessionVersion);
    if (!team) return jsonError("This login is only for the AADANT28 team. To open your business, use the normal Log in page.", 403);

    await saveTeamSession(team);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Team login error:", error);
    return jsonError("Something went wrong. Please try again.", 500);
  }
}
