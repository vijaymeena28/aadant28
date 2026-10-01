import { randomInt } from "crypto";

// Trial code helpers — admin API aur owner redeem API dono yahi use karte hain

// 0/O, 1/I/L jaise confuse karne wale letters nahi — phone pe bolna/likhna aasaan
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

export function generateTrialCode() {
  const part = () => Array.from({ length: 4 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
  return `TRIAL-${part()}-${part()}`;
}

// Owner jo type kare — spaces hatao, capital karo
export function normalizeCode(input: string) {
  return input.trim().toUpperCase().replace(/\s+/g, "");
}

// Allowed list ki entry — email lowercase, mobile last 10 digits. Galat ho toh null
export function normalizeAllowed(raw: string): string | null {
  const v = raw.trim();
  if (!v) return null;
  if (v.includes("@")) {
    const email = v.toLowerCase();
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 200 ? email : null;
  }
  const digits = v.replace(/\D/g, "").slice(-10);
  return /^[6-9]\d{9}$/.test(digits) ? digits : null;
}

// Textarea se list — comma / new line / space se alag
export function parseAllowedList(text: string) {
  const items = text.split(/[\s,;]+/).filter(Boolean);
  const valid = new Set<string>();
  const invalid: string[] = [];
  for (const item of items) {
    const n = normalizeAllowed(item);
    if (n) valid.add(n);
    else invalid.push(item);
  }
  return { valid: Array.from(valid), invalid };
}

// User ki pehchaan jo allowed list se match hogi
export function identityKeys(user: { email: string; phone: string | null }) {
  const keys = [user.email.toLowerCase()];
  const phone = user.phone ? normalizeAllowed(user.phone) : null;
  if (phone) keys.push(phone);
  return keys;
}
