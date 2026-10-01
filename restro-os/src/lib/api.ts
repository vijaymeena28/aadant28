import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSession, sessionIsCurrent } from "@/lib/auth";
import { canAccess, type Section } from "@/lib/permissions";
import { userHasAccess } from "@/lib/subscription";

export function jsonError(error: string, status: number) {
  return NextResponse.json({ success: false, error }, { status });
}

export interface AuthContext {
  userId: string;
  restaurantId: string;
  role: string;
}

// Membership lookup ka chhota cache — dashboard har 5 sec poll karta hai, har baar DB query zaroori nahi.
// Staff hataaya / role badla / password badla toh max 30 sec mein lagu hota hai.
type Membership = {
  role: string;
  isActive: boolean;
  user: { isActive: boolean; email: string; isSaasAdmin: boolean; sessionVersion: number };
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
      user: { select: { isActive: true, email: true, isSaasAdmin: true, sessionVersion: true } },
    },
  });
  if (membershipCache.size > 5000) membershipCache.clear();
  membershipCache.set(key, { at: Date.now(), value });
  return value;
}

// Role/access/password badla — is server ka cache turant bhool jaaye
export function forgetMembership(userId: string) {
  membershipCache.forEach((_, key) => {
    if (key.startsWith(`${userId}:`)) membershipCache.delete(key);
  });
}

// Har staff API isse shuru karo — login + restaurant + role check
// Role DB se aata hai (30 sec cache), taaki staff ko hataate hi access band ho jaaye
export async function requireAuth(
  section: Section
): Promise<{ ctx: AuthContext; error?: never } | { ctx?: never; error: NextResponse }> {
  const session = await getSession();
  if (!session.userId || !session.restaurantId) {
    return { error: jsonError("Not logged in", 401) };
  }

  const membership = await getMembership(session.userId, session.restaurantId);

  if (membership && !sessionIsCurrent(session, membership.user)) {
    return { error: jsonError("Your password was changed. Please log in again.", 401) };
  }

  if (!membership || !membership.isActive || !membership.user.isActive) {
    return { error: jsonError("Your access has been removed. Please contact the owner.", 403) };
  }

  if (!canAccess(membership.role, section)) {
    return { error: jsonError("You do not have permission to do this", 403) };
  }

  // Plan expire — dashboard APIs band (subscription API iske bahar hai)
  if (!(await userHasAccess(session.userId, session.restaurantId, membership.user))) {
    return { error: jsonError("Your subscription is not active. Please renew your plan.", 402) };
  }

  return {
    ctx: { userId: session.userId, restaurantId: session.restaurantId, role: membership.role },
  };
}

// Restaurant ka default outlet
export async function getOutlet(restaurantId: string) {
  return db.outlet.findFirst({
    where: { restaurantId, isActive: true },
    orderBy: { createdAt: "asc" },
  });
}
