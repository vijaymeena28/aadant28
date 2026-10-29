import { NextResponse } from "next/server";
import { PRODUCT } from "@/lib/product";
import { db } from "@/lib/db";
import { getSession, sessionIsCurrent } from "@/lib/auth";
import { canAccess, type Section } from "@/lib/permissions";
import { userHasAccess } from "@/lib/subscription";
import { resolveOutlet } from "@/lib/outlets";

export function jsonError(error: string, status: number) {
  return NextResponse.json({ success: false, error }, { status });
}

export interface AuthContext {
  userId: string;
  restaurantId: string;
  role: string;
  // Abhi chal rahi branch — saara kaam (menu, orders, billing) isi ka
  outletId: string;
  outletIsMain: boolean;
  // Staff ko ek hi branch di gayi ho toh true — branch badal nahi sakta
  outletLocked: boolean;
  // Owner ka chuna hua access (Staff page) — null = role ka default
  access: string[] | null;
}

// Membership lookup ka chhota cache — dashboard har 5 sec poll karta hai, har baar DB query zaroori nahi.
// Staff hataaya / role badla / password badla toh max 30 sec mein lagu hota hai.
type Membership = {
  role: string;
  isActive: boolean;
  outletId: string | null;
  customAccess: boolean;
  access: string[];
  user: { isActive: boolean; email: string; isSaasAdmin: boolean; sessionVersion: number };
  restaurant: { businessType: string };
};
const MEMBERSHIP_TTL_MS = 30_000;
const membershipCache = new Map<string, { at: number; value: Membership | null }>();

export async function getMembership(userId: string, restaurantId: string) {
  const key = `${userId}:${restaurantId}`;
  const hit = membershipCache.get(key);
  if (hit && Date.now() - hit.at < MEMBERSHIP_TTL_MS) return hit.value;

  const value = await db.restaurantUser.findUnique({
    where: { userId_restaurantId: { userId, restaurantId } },
    select: {
      role: true,
      isActive: true,
      outletId: true,
      customAccess: true,
      access: true,
      user: { select: { isActive: true, email: true, isSaasAdmin: true, sessionVersion: true } },
      restaurant: { select: { businessType: true } },
    },
  });
  if (membershipCache.size > 5000) membershipCache.clear();
  // Hotel (hotel-os ka business) yahan nahi khulta — ek hi login dono mein hai
  const own = value && value.restaurant.businessType === PRODUCT ? value : null;
  membershipCache.set(key, { at: Date.now(), value: own });
  return own;
}

// Role/access/password badla — is server ka cache turant bhool jaaye
export function forgetMembership(userId: string) {
  membershipCache.forEach((_, key) => {
    if (key.startsWith(`${userId}:`)) membershipCache.delete(key);
  });
}

// Owner ne access chuna ho toh wahi list, warna null (role ka default)
export const accessOf = (m: { customAccess: boolean; access: string[] } | null | undefined) => (m?.customAccess ? m.access : null);

// Har staff API isse shuru karo — login + restaurant + role check
// Role DB se aata hai (30 sec cache), taaki staff ko hataate hi access band ho jaaye
// section ki list di ho toh unme se koi bhi ek chalega (jaise ["members", "clients"])
export async function requireAuth(
  section: Section | Section[]
): Promise<{ ctx: AuthContext; error?: never } | { ctx?: never; error: NextResponse }> {
  const session = await getSession();
  if (!session.userId) {
    return { error: jsonError("Not logged in", 401) };
  }
  if (!session.restaurantId) {
    return { error: jsonError("Please set up your gym first", 400) };
  }

  const membership = await getMembership(session.userId, session.restaurantId);

  if (membership && !sessionIsCurrent(session, membership.user)) {
    return { error: jsonError("Your password was changed. Please log in again.", 401) };
  }

  if (!membership || !membership.isActive || !membership.user.isActive) {
    return { error: jsonError("Your access has been removed. Please contact the owner.", 403) };
  }

  const access = accessOf(membership);
  if (!(Array.isArray(section) ? section : [section]).some((s) => canAccess(membership.role, s, access))) {
    return { error: jsonError("You do not have permission to do this", 403) };
  }

  const { outlet } = await resolveOutlet(session.restaurantId, { assigned: membership.outletId, chosen: session.outletId });
  if (!outlet) return { error: jsonError("No branch found for this restaurant", 404) };

  // Plan expire — dashboard APIs band (subscription API iske bahar hai). Har branch ka plan alag.
  if (!(await userHasAccess(session.userId, session.restaurantId, membership.user, outlet))) {
    return { error: jsonError("Your subscription is not active. Please renew your plan.", 402) };
  }

  return {
    ctx: {
      userId: session.userId,
      restaurantId: session.restaurantId,
      role: membership.role,
      outletId: outlet.id,
      outletIsMain: outlet.isMain,
      outletLocked: !!membership.outletId,
      access,
    },
  };
}

// Is login ka HR / trainer profile (StaffMember) — trainer ke clients isi id se
export async function myStaffId(ctx: AuthContext) {
  const s = await db.staffMember.findUnique({ where: { restaurantId_userId: { restaurantId: ctx.restaurantId, userId: ctx.userId } }, select: { id: true } });
  return s?.id ?? null;
}

// Trainer ke clients — member ka trainer ya chal rahe PT plan ka trainer
export const clientWhere = (staffId: string) => ({
  OR: [{ trainerId: staffId }, { memberships: { some: { trainerId: staffId, status: "ACTIVE" } } }],
});

// Ye member dikh sakta hai? "All members" wale ko sab; "My clients" wale ko sirf apne
export async function canSeeMember(ctx: AuthContext, memberId: string) {
  if (canAccess(ctx.role, "members", ctx.access)) {
    return !!(await db.gymMember.findFirst({ where: { id: memberId, outletId: ctx.outletId }, select: { id: true } }));
  }
  if (!canAccess(ctx.role, "clients", ctx.access)) return false;
  const staffId = await myStaffId(ctx);
  if (!staffId) return false;
  return !!(await db.gymMember.findFirst({ where: { id: memberId, outletId: ctx.outletId, ...clientWhere(staffId) }, select: { id: true } }));
}

// Branch ka record — outletId diya ho toh wahi (usi restaurant ka), warna main branch
export async function getOutlet(restaurantId: string, outletId?: string) {
  return db.outlet.findFirst({
    where: { restaurantId, isActive: true, ...(outletId ? { id: outletId } : {}) },
    orderBy: { createdAt: "asc" },
  });
}
