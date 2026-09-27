// Session cookie config — auth.ts aur middleware dono yahi use karte hain
export const SESSION_COOKIE = "restroos-session";

export const sessionOptions = {
  password: process.env.SESSION_SECRET as string,
  cookieName: SESSION_COOKIE,
  cookieOptions: {
    secure: process.env.NODE_ENV === "production",
    httpOnly: true,
    sameSite: "lax" as const,
    maxAge: 60 * 60 * 24 * 7,
    path: "/",
  },
};
