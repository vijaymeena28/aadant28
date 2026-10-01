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
