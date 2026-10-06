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
}

// Password badla (sessionVersion +1) toh purane cookies mismatch — dobara login
export function sessionIsCurrent(session: { sessionVersion?: number }, user: { sessionVersion: number }) {
  return (session.sessionVersion ?? 0) === user.sessionVersion;
}

export async function getSession() {
  const session = await getIronSession<SessionData>(await cookies(), sessionOptions);
  return session;
}
