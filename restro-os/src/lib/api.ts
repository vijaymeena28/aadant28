import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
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

// Har staff API isse shuru karo — login + restaurant + role check
// Role DB se fresh aata hai, taaki staff ko hataate hi access band ho jaaye
export async function requireAuth(
  section: Section
): Promise<{ ctx: AuthContext; error?: never } | { ctx?: never; error: NextResponse }> {
  const session = await getSession();
  if (!session.userId || !session.restaurantId) {
    return { error: jsonError("Not logged in", 401) };
  }

  const membership = await db.restaurantUser.findUnique({
    where: {
      userId_restaurantId: { userId: session.userId, restaurantId: session.restaurantId },
    },
    include: { user: { select: { isActive: true, email: true, isSaasAdmin: true } } },
  });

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
