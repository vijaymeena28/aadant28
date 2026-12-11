import { createHmac, randomBytes, randomInt, timingSafeEqual } from "crypto";
import { BUSINESS } from "@/lib/business";
import { emailConfigured, emailLayout, sendEmail } from "@/lib/email";
import { rateCount, rateLimit } from "@/lib/rate-limit";

// AADANT28 Admin panel kholne se pehle admin ke email pe 6 ank ka code — password chori ho jaaye toh bhi panel na khule.
// Ek baar sahi code → usi browser mein 12 ghante (logout / password badla / doosra login → phir se code).
// Email band ho jaaye aur panel kholna zaroori ho: Vercel (aadant28) mein ADMIN_EMAIL_CODE=off, phir redeploy.
// Laptop pe email set nahi hota → code nahi (ADMIN_EMAIL_CODE=on se laptop pe bhi; code tab server log mein chhapta hai).

const TTL_MS = 10 * 60_000;
export const ADMIN_OK_MS = 12 * 60 * 60_000;
const MAX_WRONG = 5;
const WRONG_WINDOW = 60 * 60_000;

function setting() {
  return (process.env.ADMIN_EMAIL_CODE || "").trim().toLowerCase();
}

export function adminCodeOn() {
  if (setting() === "off") return false;
  return setting() === "on" || emailConfigured();
}

function sign(userId: string, email: string, code: string, exp: number, nonce: string) {
  const secret = process.env.SESSION_SECRET;
  if (!secret) throw new Error("SESSION_SECRET is missing");
  return createHmac("sha256", secret).update(`admin-code:${userId}:${email}:${code}:${exp}:${nonce}`).digest("base64url");
}

export function newAdminCode(userId: string, email: string) {
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const exp = Date.now() + TTL_MS;
  const nonce = randomBytes(9).toString("base64url");
  return { code, token: `${exp}.${nonce}.${sign(userId, email, code, exp, nonce)}` };
}

// null = code sahi; warna admin ko dikhane wala message
export async function checkAdminCode(userId: string, email: string, code: string | undefined, token: string | undefined): Promise<string | null> {
  const [expText, nonce, sig] = String(token || "").split(".");
  const exp = Number(expText);
  if (!nonce || !sig || !Number.isFinite(exp)) return "Please tap \"Send code\" and try again.";
  if (Date.now() > exp) return "This code has expired. Please tap \"Send a new code\".";

  const wrongKey = `admin-code-wrong:${nonce}`;
  if ((await rateCount(wrongKey, WRONG_WINDOW)) >= MAX_WRONG) {
    return "Too many wrong tries. Please tap \"Send a new code\".";
  }

  const given = String(code || "").replace(/\D/g, "");
  const want = sign(userId, email, given.length === 6 ? given : "-", exp, nonce);
  const ok = given.length === 6 && want.length === sig.length && timingSafeEqual(Buffer.from(want), Buffer.from(sig));
  if (!ok) {
    await rateLimit(wrongKey, MAX_WRONG, WRONG_WINDOW);
    return "The code is not correct. Please check the email and try again.";
  }
  return null;
}

export async function emailAdminCode(email: string, name: string, code: string) {
  const minutes = TTL_MS / 60_000;
  return sendEmail(
    email,
    `${code} is your ${BUSINESS.brand} admin code`,
    emailLayout(
      "Your admin panel code",
      `<p>Hi ${escapeHtml(name)},</p>
       <p>Enter this code to open the ${BUSINESS.brand} admin panel:</p>
       <p style="font-size:32px;font-weight:bold;letter-spacing:8px;margin:16px 0">${code}</p>
       <p>The code works for ${minutes} minutes.</p>
       <p style="color:#B42318;font-size:13px">If you did not try to open the admin panel, someone may know your password. Change your password now.</p>`
    ),
    `Hi ${name},\n\nYour ${BUSINESS.brand} admin panel code is ${code}\nIt works for ${minutes} minutes.\n\nIf you did not try to open the admin panel, someone may know your password. Change your password now.`
  );
}

// in***@gmail.com — screen pe poora email na dikhe
export function maskEmail(email: string) {
  const [user, domain] = email.split("@");
  if (!domain) return email;
  return `${user.slice(0, 2)}${"*".repeat(Math.max(3, user.length - 2))}@${domain}`;
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);
}
