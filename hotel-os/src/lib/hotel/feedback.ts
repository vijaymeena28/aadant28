import { db } from "@/lib/db";
import { newToken } from "@/lib/hotel/requests";

// Booking ka public token (bill / feedback / pre check-in link sab isi se) — na ho toh bana do
async function publicToken(b: { id: string; publicToken: string | null }) {
  if (b.publicToken) return b.publicToken;
  const token = newToken(16);
  await db.booking.update({ where: { id: b.id }, data: { publicToken: token } });
  return token;
}

// Check-out ke baad guest ko feedback link — /hotel/f/<token>
export async function feedbackLink(b: { id: string; publicToken: string | null }, origin: string) {
  return `${origin}/hotel/f/${await publicToken(b)}`;
}

// Booking ke baad pre check-in link — aane se pehle ID / saath ke guests — /hotel/c/<token>
export async function checkinLink(b: { id: string; publicToken: string | null }, origin: string) {
  return `${origin}/hotel/c/${await publicToken(b)}`;
}
