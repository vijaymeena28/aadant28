import { getIronSession } from "iron-session";
import { cookies } from "next/headers";

export interface SessionData {
  userId: string;
  email: string;
  name: string;
  isSaasAdmin: boolean;
  restaurantId?: string;
  restaurantName?: string;
  role?: string;
}

const sessionOptions = {
  password: process.env.SESSION_SECRET as string,
  cookieName: "restroos-session",
  cookieOptions: {
    secure: process.env.NODE_ENV === "production",
    httpOnly: true,
    sameSite: "lax" as const,
    maxAge: 60 * 60 * 24 * 7,
    path: "/",
  },
};

export async function getSession() {
  const session = await getIronSession<SessionData>(await cookies(), sessionOptions);
  return session;
}