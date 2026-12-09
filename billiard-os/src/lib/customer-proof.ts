import { createHmac, timingSafeEqual } from "crypto";
import { cookies } from "next/headers";

// QR customer ka phone "saabit" — jis phone (device) se is number pe order hua, usi pe signed cookie.
// "Welcome back Rahul · Your usual" sirf usi device ko dikhta hai — warna koi bhi table QR se kisi ka bhi number daal ke
// uska naam aur pasand pata kar leta. Loyalty stamps (bina naam) pehle jaise number se dikhte hain.
const NAME = "aadant_cp";

function sign(phone: string) {
  const secret = process.env.SESSION_SECRET;
  if (!secret) return null;
  return createHmac("sha256", secret).update(`customer-phone:${phone}`).digest("base64url").slice(0, 32);
}

export async function rememberPhone(phone: string) {
  const sig = sign(phone);
  if (!sig) return;
  (await cookies()).set(NAME, `${phone}.${sig}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 365 * 24 * 60 * 60,
  });
}

export async function provedPhone(phone: string) {
  const want = sign(phone);
  if (!want) return false;
  const [p, s] = ((await cookies()).get(NAME)?.value || "").split(".");
  if (p !== phone || !s || s.length !== want.length) return false;
  return timingSafeEqual(Buffer.from(s), Buffer.from(want));
}
