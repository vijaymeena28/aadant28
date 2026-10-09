import { createHmac, timingSafeEqual } from "crypto";

// Room page pe guest ki pehchaan — booking wale mobile ke aakhri 4 ank sahi daale toh ye "pass" milta hai.
// Phone (localStorage) mein rehta hai; check-out hote hi apne aap bekaar (API booking ka status dekhti hai).

function sign(text: string) {
  return createHmac("sha256", process.env.SESSION_SECRET || "").update(`room-pass:${text}`).digest("base64url").slice(0, 32);
}

export function makePass(bookingId: string, roomId: string) {
  return `${bookingId}.${sign(`${bookingId}.${roomId}`)}`;
}

// Sahi pass ho toh bookingId, warna null
export function readPass(pass: unknown, roomId: string) {
  const [bookingId, sig] = String(pass ?? "").split(".");
  if (!bookingId || !sig) return null;
  const a = Buffer.from(sign(`${bookingId}.${roomId}`));
  const b = Buffer.from(sig);
  return a.length === b.length && timingSafeEqual(a, b) ? bookingId : null;
}
