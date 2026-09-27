import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { canAccess, type Section } from "@/lib/permissions";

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
    include: { user: { select: { isActive: true } } },
  });

  if (!membership || !membership.isActive || !membership.user.isActive) {
    return { error: jsonError("Access removed. Owner se contact karo.", 403) };
  }

  if (!canAccess(membership.role, section)) {
    return { error: jsonError("Aapko is kaam ki permission nahi hai", 403) };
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
