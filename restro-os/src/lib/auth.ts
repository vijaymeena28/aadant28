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
}

export async function getSession() {
  const session = await getIronSession<SessionData>(await cookies(), sessionOptions);
  return session;
}
