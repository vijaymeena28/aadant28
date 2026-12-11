import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSession, sessionIsCurrent } from "@/lib/auth";
import { adminCodeOn } from "@/lib/admin-code";

// AADANT28 Admin (SaaS owner) — sirf users.isSaasAdmin = true wale
// Har admin API isse shuru karo. isSaasAdmin DB se fresh padhte hain (session pe bharosa nahi)
// Upar se: email pe aaya code (lib/admin-code.ts) — usi browser mein 12 ghante tak

type Session = Awaited<ReturnType<typeof getSession>>;
type AdminRow = { id: string; sessionVersion: number };

// Admin hai (password se login) — code abhi baaki ho sakta hai
export async function getAdminCandidate() {
  const session = await getSession();
  if (!session.userId) return null;
  const user = await db.user.findUnique({
    where: { id: session.userId },
    select: { id: true, name: true, email: true, isSaasAdmin: true, isActive: true, sessionVersion: true },
  });
  return user && user.isSaasAdmin && user.isActive && sessionIsCurrent(session, user) ? { user, session } : null;
}

// Isi admin ne, isi password ke saath, 12 ghante ke andar code diya? (doosre ka / purana code nahi chalta)
export function adminCodeVerified(session: Session, user: AdminRow) {
  if (!adminCodeOn()) return true;
  const ok = session.adminOk;
  return !!ok && ok.u === user.id && ok.v === user.sessionVersion && ok.until > Date.now();
}

export async function getAdminUser() {
  const c = await getAdminCandidate();
  return c && adminCodeVerified(c.session, c.user) ? c.user : null;
}

export async function requireAdmin(): Promise<
  { admin: NonNullable<Awaited<ReturnType<typeof getAdminUser>>>; error?: never } | { admin?: never; error: NextResponse }
> {
  const c = await getAdminCandidate();
  if (!c) {
    return { error: NextResponse.json({ success: false, error: "Admin access only" }, { status: 403 }) };
  }
  if (!adminCodeVerified(c.session, c.user)) {
    return {
      error: NextResponse.json(
        { success: false, error: "Please reload the page and enter the code sent to your email", code: "ADMIN_CODE" },
        { status: 403 }
      ),
    };
  }
  return { admin: c.user };
}
