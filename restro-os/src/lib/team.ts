import { randomBytes } from "crypto";
import { getIronSession } from "iron-session";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import type { BusinessType } from "@prisma/client";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { demoTokenHash, teamUser, type TeamUser } from "@/lib/demo";
import { TEAM_COOKIE, sessionOptions } from "@/lib/session-config";

// ===========================================================================
// AADANT28 TEAM LOGIN (aadant28.in/team) — developer, editor, sales partner aur admin.
// Alag cookie: restaurant demo kholne pe restaurant wali cookie demo ki ho jaati hai, par Team page khula rehta hai.
// Cookie mein sirf kaun + password-version; team mein hai ya nahi, har baar database se (lib/demo.ts teamUser).
// ===========================================================================

export interface TeamSession {
  userId?: string;
  sessionVersion?: number;
}

export async function getTeamSession() {
  return getIronSession<TeamSession>(await cookies(), { ...sessionOptions, cookieName: TEAM_COOKIE });
}

export async function saveTeamSession(user: { id: string; sessionVersion: number }) {
  const s = await getTeamSession();
  s.userId = user.id;
  s.sessionVersion = user.sessionVersion;
  await s.save();
}

// Team login — apni cookie se; na ho toh aam login (jaise /sales/login ya /login se aaya sales partner / admin)
export async function getTeamUser(): Promise<TeamUser | null> {
  const t = await getTeamSession();
  const own = t.userId ? await teamUser(t.userId, t.sessionVersion) : null;
  if (own) return own;
  const s = await getSession();
  return s.userId && !s.demo ? teamUser(s.userId, s.sessionVersion) : null;
}

export async function requireTeam() {
  const user = await getTeamUser();
  if (!user) return { error: NextResponse.json({ success: false, error: "Please log in to the team account" }, { status: 401 }) } as const;
  return { user } as const;
}

const TICKET_MS = 60_000;

// "Open demo" ka ek baar wala ticket (1 minute). null = is app ka demo abhi bana nahi
export async function newDemoTicket(userId: string, product: BusinessType) {
  if (!(await db.demoBusiness.findUnique({ where: { product }, select: { product: true } }))) return null;
  const token = randomBytes(24).toString("base64url");
  await db.$transaction([
    // Bina use ke purane ticket saaf
    db.demoTicket.deleteMany({ where: { expiresAt: { lt: new Date() } } }),
    db.demoTicket.create({ data: { tokenHash: demoTokenHash(token), product, userId, expiresAt: new Date(Date.now() + TICKET_MS) } }),
  ]);
  return token;
}

// Team member ka login kisi aur kaam ka bhi hai (business / sales partner / admin)? Tab yahan se off / naya password
// uske doosre kaam ko nahi chhoota.
export async function teamLoginIsShared(userId: string) {
  const u = await db.user.findUnique({
    where: { id: userId },
    select: { isSaasAdmin: true, signupProduct: true, salesAgent: { select: { id: true } }, _count: { select: { restaurantUsers: true } } },
  });
  if (!u) return false;
  if (u.isSaasAdmin || u.signupProduct || u.salesAgent || u._count.restaurantUsers > 0) return true;
  return !!(await db.subscription.findFirst({ where: { userId }, select: { id: true } }));
}
