import { createCipheriv, createDecipheriv, randomBytes } from "crypto";

// Owner ki Razorpay secret keys DB mein AES-256-GCM se encrypted rehti hain
// Key: PAYMENT_ENCRYPTION_KEY (.env) — 32 bytes base64. Isko badla toh purane secrets decrypt nahi honge!

function getKey() {
  const raw = process.env.PAYMENT_ENCRYPTION_KEY;
  if (!raw) throw new Error("PAYMENT_ENCRYPTION_KEY is not set");
  const key = Buffer.from(raw, "base64");
  if (key.length !== 32) throw new Error("PAYMENT_ENCRYPTION_KEY must be 32 bytes (base64)");
  return key;
}

// Format: iv.tag.ciphertext (base64)
export function encrypt(plain: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", getKey(), iv);
  const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), data].map((b) => b.toString("base64")).join(".");
}

export function decrypt(sealed: string) {
  const [iv, tag, data] = sealed.split(".").map((p) => Buffer.from(p, "base64"));
  const decipher = createDecipheriv("aes-256-gcm", getKey(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
}
