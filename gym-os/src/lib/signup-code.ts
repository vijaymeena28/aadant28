import { createHmac, randomBytes, randomInt, timingSafeEqual } from "crypto";
import { BUSINESS } from "@/lib/business";
import { db } from "@/lib/db";
import { PRODUCT } from "@/lib/product";
import { emailConfigured, emailLayout, sendEmail } from "@/lib/email";
import { rateCount, rateLimit } from "@/lib/rate-limit";

// Sign-up pe email ka 6 ank ka code — account tabhi banta hai jab email asli ho (code wahan pahunche).
// Database mein kuch nahi rakhte: code ka "signed token" browser ke paas rehta hai (SESSION_SECRET se),
// asli code sirf email mein. Galat code ki ginti counters table mein (rate-limit wala).

const TTL_MS = 10 * 60_000; // code 10 minute chalta hai
const MAX_WRONG = 5; // ek code pe 5 galat koshish
const WRONG_WINDOW = 60 * 60_000;

// Email bhejne ki setting (Resend) na ho, ya Resend bole ki setting hi galat hai (key / sender domain / quota khatam),
// toh sign-up pehle jaisa bina code ke chalta hai — koi atke nahi.
// Laptop (next dev, setting nahi) pe code email ki jagah terminal mein chhapta hai, taaki test ho sake.
export async function signupCodeOn() {
  if (!emailConfigured()) return process.env.NODE_ENV === "development";
  return !(await mailSettingBroken());
}

// "Setting galat" ka nishaan — har app ka alag (counters table ek hai, 4 apps ki); 15 minute tak, phir code dobara try hota hai
const BROKEN_KEY = `signup-mail-broken:${PRODUCT}`;
const BROKEN_FOR_SECONDS = 15 * 60;
const SETTING_ERRORS = ["missing_api_key", "invalid_api_key", "restricted_api_key", "invalid_from_address", "daily_quota_exceeded", "monthly_quota_exceeded"];

// Resend ke jawab se: setting ki galti (key galat / domain verify nahi / quota khatam) — thodi der ki dikkat (429, 500) nahi
// (Galat key pe Resend kabhi 401, kabhi 400 "validation_error: API key is invalid" deta hai; galat EMAIL_FROM pe 422
// "Invalid `from` field" — isliye message bhi dekhte hain)
export function isMailSettingError(r: { status?: number; code?: string; error?: string }) {
  return (
    r.status === 401 ||
    r.status === 403 ||
    SETTING_ERRORS.includes(r.code || "") ||
    /api key|domain is not verified|verify a domain|from address|invalid .from. field|quota/i.test(r.error || "")
  );
}

export async function noteMailSettingBroken() {
  const until = Math.floor(Date.now() / 1000) + BROKEN_FOR_SECONDS;
  try {
    await db.$executeRaw`
      INSERT INTO counters (key, value) VALUES (${BROKEN_KEY}, ${until})
      ON CONFLICT (key) DO UPDATE SET value = ${until}
    `;
  } catch (error) {
    console.error("Sign-up mail flag error:", error);
  }
}

async function mailSettingBroken() {
  try {
    const rows = await db.$queryRaw<{ value: number }[]>`SELECT value FROM counters WHERE key = ${BROKEN_KEY}`;
    return Number(rows[0]?.value ?? 0) > Date.now() / 1000;
  } catch {
    return false;
  }
}

function sign(email: string, code: string, exp: number, nonce: string) {
  const secret = process.env.SESSION_SECRET;
  if (!secret) throw new Error("SESSION_SECRET is missing");
  return createHmac("sha256", secret).update(`signup-code:${email}:${code}:${exp}:${nonce}`).digest("base64url");
}

export function newSignupCode(email: string) {
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const exp = Date.now() + TTL_MS;
  const nonce = randomBytes(9).toString("base64url");
  return { code, token: `${exp}.${nonce}.${sign(email, code, exp, nonce)}` };
}

// null = code sahi; warna user ko dikhane wala message
export async function checkSignupCode(email: string, code: string | undefined, token: string | undefined): Promise<string | null> {
  const [expText, nonce, sig] = String(token || "").split(".");
  const exp = Number(expText);
  if (!nonce || !sig || !Number.isFinite(exp)) return "Please tap \"Resend code\" and try again.";
  if (Date.now() > exp) return "This code has expired. Please tap \"Resend code\" for a new one.";

  const wrongKey = `signup-code-wrong:${nonce}`;
  if ((await rateCount(wrongKey, WRONG_WINDOW)) >= MAX_WRONG) {
    return "Too many wrong tries. Please tap \"Resend code\" for a new code.";
  }

  const given = String(code || "").replace(/\D/g, "");
  const want = sign(email, given.length === 6 ? given : "-", exp, nonce);
  const ok = given.length === 6 && want.length === sig.length && timingSafeEqual(Buffer.from(want), Buffer.from(sig));
  if (!ok) {
    await rateLimit(wrongKey, MAX_WRONG, WRONG_WINDOW);
    return "The code is not correct. Please check the email and try again.";
  }
  return null;
}

export async function emailSignupCode(email: string, name: string, code: string) {
  const minutes = TTL_MS / 60_000;
  return sendEmail(
    email,
    `${code} is your ${BUSINESS.brand} sign-up code`,
    emailLayout(
      "Your sign-up code",
      `<p>Hi ${escapeHtml(name)},</p>
       <p>Enter this code on the sign-up page to create your ${BUSINESS.brand} account:</p>
       <p style="font-size:32px;font-weight:bold;letter-spacing:8px;margin:16px 0">${code}</p>
       <p>The code works for ${minutes} minutes.</p>
       <p style="color:#5B6B82;font-size:13px">If you did not try to sign up, you can ignore this email. No account will be made.</p>`
    ),
    `Hi ${name},\n\nYour ${BUSINESS.brand} sign-up code is ${code}\nIt works for ${minutes} minutes.\n\nIf you did not try to sign up, ignore this email.`
  );
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);
}
