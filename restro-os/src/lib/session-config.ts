// Session cookie config — auth.ts aur middleware dono yahi use karte hain
export const SESSION_COOKIE = "restroos-session";
// AADANT28 team ka alag login (aadant28.in/team) — lib/team.ts
export const TEAM_COOKIE = "aadant28-team";

// Secret na ho toh saaf error — warna login pe ajeeb iron-session crash aata hai
const SESSION_SECRET = process.env.SESSION_SECRET;
if (!SESSION_SECRET || SESSION_SECRET.length < 32) {
  throw new Error("SESSION_SECRET env var is missing or shorter than 32 characters");
}

// Login tab tak rahe jab tak user khud Logout na kare: cookie 1 saal ki, aur dashboard kholne pe
// (din mein ek baar, middleware) ginti dobara shuru. Password badla / account band / staff hataya — tab bhi turant logout
// (sessionVersion + isActive ki jaanch waisi hi hai).
export const SESSION_SECONDS = 60 * 60 * 24 * 365;
export const SESSION_RENEW_AFTER_MS = 24 * 60 * 60 * 1000;

export const sessionOptions = {
  password: SESSION_SECRET,
  // Seal ke andar ki miyaad — iron-session ka default 14 din hai
  ttl: SESSION_SECONDS,
  cookieName: SESSION_COOKIE,
  cookieOptions: {
    secure: process.env.NODE_ENV === "production",
    httpOnly: true,
    sameSite: "lax" as const,
    maxAge: SESSION_SECONDS - 60,
    path: "/",
  },
};
