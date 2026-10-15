// Session cookie config — auth.ts aur middleware dono yahi use karte hain
// restro-os / hotel-os se alag naam — same domain pe teeno ka login aapas mein na takraaye
export const SESSION_COOKIE = "billiardos-session";

// Secret na ho toh saaf error — warna login pe ajeeb iron-session crash aata hai
const SESSION_SECRET = process.env.SESSION_SECRET;
if (!SESSION_SECRET || SESSION_SECRET.length < 32) {
  throw new Error("SESSION_SECRET env var is missing or shorter than 32 characters");
}

export const sessionOptions = {
  password: SESSION_SECRET,
  cookieName: SESSION_COOKIE,
  cookieOptions: {
    secure: process.env.NODE_ENV === "production",
    httpOnly: true,
    sameSite: "lax" as const,
    maxAge: 60 * 60 * 24 * 7,
    // Cookie sirf aadant28.in/billiard/... pe jaaye — restaurant/hotel site ko dikhe hi nahi
    path: "/billiard",
  },
};
