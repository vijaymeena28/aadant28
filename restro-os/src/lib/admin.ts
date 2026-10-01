import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSession, sessionIsCurrent } from "@/lib/auth";

// AADANT28 Admin (SaaS owner) — sirf users.isSaasAdmin = true wale
// Har admin API isse shuru karo. isSaasAdmin DB se fresh padhte hain (session pe bharosa nahi)

export async function getAdminUser() {
  const session = await getSession();
  if (!session.userId) return null;
  const user = await db.user.findUnique({
    where: { id: session.userId },
    select: { id: true, name: true, email: true, isSaasAdmin: true, isActive: true, sessionVersion: true },
  });
  return user && user.isSaasAdmin && user.isActive && sessionIsCurrent(session, user) ? user : null;
}

export async function requireAdmin(): Promise<
  { admin: NonNullable<Awaited<ReturnType<typeof getAdminUser>>>; error?: never } | { admin?: never; error: NextResponse }
> {
  const admin = await getAdminUser();
  if (!admin) {
    return { error: NextResponse.json({ success: false, error: "Admin access only" }, { status: 403 }) };
  }
  return { admin };
}
