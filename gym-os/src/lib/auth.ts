import { getIronSession } from "iron-session";
import { cookies } from "next/headers";
import { sessionOptions } from "@/lib/session-config";

export interface SessionData {
  userId: string;
  email: string;
  name: string;
  isSaasAdmin: boolean;
  restaurantId?: string;
  restaurantName?: string;
  role?: string;
  // Owner/manager ne kaunsi branch chuni hai (multi-branch)
  outletId?: string;
  sessionVersion?: number;
  // Cookie pichli baar kab nayi hui (middleware) — login apne aap khatam na ho
  renewedAt?: number;
  // Admin panel ka email code diya (restro-os lib/admin-code.ts) — kis user ne, kis password-version pe, kab tak
  adminOk?: { u: string; v: number; until: number };
}

// Password badla (sessionVersion +1) toh purane cookies mismatch — dobara login
export function sessionIsCurrent(session: { sessionVersion?: number }, user: { sessionVersion: number }) {
  return (session.sessionVersion ?? 0) === user.sessionVersion;
}

export async function getSession() {
  const session = await getIronSession<SessionData>(await cookies(), sessionOptions);
  return session;
}
