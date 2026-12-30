import { createHash } from "crypto";
import { NextResponse } from "next/server";
import type { BusinessType } from "@prisma/client";
import { db } from "@/lib/db";

// SHARED (chaaron app mein same file) — AADANT28 team ke common demo account (aadant28.in/team).
// Demo ka login = ek khaas user jiska password kisi ko nahi pata; sirf /api/auth/demo ek baar wale ticket se khulta hai.
// Session mein "demo" (kis team member ne khola) likha rehta hai: getSession har baar dekhta hai ki woh abhi team mein hai,
// isliye admin login off kare toh khula hua demo bhi turant band. Demo mein kya band hai: lib/demo-block.ts

// ".invalid" pata kabhi asli nahi ho sakta — na koi register kar sakta hai, na is par email jaata hai
export const DEMO_EMAIL: Record<BusinessType, string> = {
  RESTAURANT: "demo-restaurant@aadant28.invalid",
  HOTEL: "demo-hotel@aadant28.invalid",
  BILLIARD: "demo-billiard@aadant28.invalid",
  GYM: "demo-gym@aadant28.invalid",
};
export const DEMO_EMAILS: string[] = Object.values(DEMO_EMAIL);

export const demoTokenHash = (token: string) => createHash("sha256").update(`demo-ticket:${token}`).digest("hex");

const TEAM_SELECT = {
  id: true,
  name: true,
  email: true,
  isActive: true,
  isSaasAdmin: true,
  sessionVersion: true,
  teamMember: { select: { id: true, role: true, isActive: true, mustChangePassword: true } },
  salesAgent: { select: { id: true, isActive: true, mustChangePassword: true } },
} as const;

// Ye login abhi AADANT28 team mein hai? (admin / chalu team member / chalu sales partner) — warna null
export async function teamUser(userId: string, sessionVersion: number | undefined) {
  const u = await db.user.findUnique({ where: { id: userId }, select: TEAM_SELECT });
  if (!u || !u.isActive || u.sessionVersion !== (sessionVersion ?? 0)) return null;
  const member = u.teamMember?.isActive ? u.teamMember : null;
  const sales = u.salesAgent?.isActive ? u.salesAgent : null;
  if (!u.isSaasAdmin && !member && !sales) return null;
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    sessionVersion: u.sessionVersion,
    isAdmin: u.isSaasAdmin,
    member,
    sales,
    // Admin ka diya temporary password — pehle apna banao
    mustChangePassword: !!(member?.mustChangePassword || sales?.mustChangePassword),
  };
}
export type TeamUser = NonNullable<Awaited<ReturnType<typeof teamUser>>>;

export const DEMO_OFF_MESSAGE = "This is turned off in the demo account.";
export const demoOff = () => NextResponse.json({ success: false, error: DEMO_OFF_MESSAGE, code: "DEMO" }, { status: 403 });

// Ticket use karo (ek hi baar) → demo ka login + kaun khol raha hai; galat / purana / team se hata hua = null
export async function redeemDemoTicket(token: string, product: BusinessType) {
  if (!token || token.length > 100) return null;
  const tokenHash = demoTokenHash(token);
  const ticket = await db.demoTicket.findUnique({ where: { tokenHash } });
  if (!ticket || ticket.product !== product) return null;
  const { count } = await db.demoTicket.deleteMany({ where: { tokenHash } });
  if (count !== 1 || ticket.expiresAt < new Date()) return null;

  const opener = await db.user.findUnique({ where: { id: ticket.userId }, select: { sessionVersion: true } });
  const team = opener && (await teamUser(ticket.userId, opener.sessionVersion));
  if (!team || team.mustChangePassword) return null;

  const demo = await db.demoBusiness.findUnique({ where: { product } });
  if (!demo) return null;
  const [user, business] = await Promise.all([
    db.user.findUnique({ where: { id: demo.userId }, select: { id: true, email: true, name: true, sessionVersion: true, isActive: true } }),
    db.restaurant.findUnique({ where: { id: demo.restaurantId }, select: { id: true, name: true } }),
  ]);
  if (!user?.isActive || !business) return null;
  return { user, business, opener: { u: team.id, v: team.sessionVersion } };
}

// Admin panel ki list / ginti mein team ke demo business nahi dikhte (table na mile toh bhi panel chale)
export async function demoBusinessIds() {
  try {
    return (await db.demoBusiness.findMany({ select: { restaurantId: true } })).map((d) => d.restaurantId);
  } catch {
    return [];
  }
}
