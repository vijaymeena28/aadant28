import { db } from "@/lib/db";

// Guest ki ID photo — check-out (ya request reject / cancel) ke 30 din baad delete. Baaki jaankari (naam, ID number, booking) rehti hai.
// Chalti / aage ki booking ki photo kabhi nahi hatti.
export const ID_PHOTO_DAYS = 30;
const DAY_MS = 86_400_000;

export async function purgeOldIdPhotos() {
  const cutoff = new Date(Date.now() - ID_PHOTO_DAYS * DAY_MS);
  const docs = await db.guestDocument.findMany({
    where: { createdAt: { lt: cutoff } },
    // QR request ki photo, ya pre check-in (seedha booking) ki
    select: { id: true, bookingId: true, request: { select: { status: true, updatedAt: true, bookingId: true } } },
    take: 500,
  });
  if (!docs.length) return 0;

  const bookings = await db.booking.findMany({
    where: { id: { in: docs.map((d) => d.bookingId ?? d.request?.bookingId).filter((x): x is string => !!x) } },
    select: { id: true, status: true, checkedOutAt: true, cancelledAt: true, updatedAt: true },
  });
  const byId = new Map(bookings.map((b) => [b.id, b]));

  const old = docs.filter((d) => {
    const bid = d.bookingId ?? d.request?.bookingId;
    const b = bid ? byId.get(bid) : null;
    if (b) {
      if (b.status === "RESERVED" || b.status === "CHECKED_IN") return false;
      const ended = b.checkedOutAt ?? b.cancelledAt ?? b.updatedAt;
      return ended < cutoff;
    }
    // Booking bani hi nahi (pending / reject / cancel) — request ka aakhri badlav 30 din purana
    // Booking hi nahi mili (pre check-in wali booking delete) — purani photo hata do
    if (!d.request) return true;
    return d.request.status !== "PENDING" && d.request.updatedAt < cutoff;
  });
  if (!old.length) return 0;
  const { count } = await db.guestDocument.deleteMany({ where: { id: { in: old.map((d) => d.id) } } });
  return count;
}

// Dashboard khulte waqt bhi (ghante mein ek baar) — cron na chale toh bhi photo purani na rahe
let lastRun = 0;
export function purgeSoon() {
  if (Date.now() - lastRun < 60 * 60_000) return;
  lastRun = Date.now();
  purgeOldIdPhotos().catch((e) => console.error("ID photo cleanup error:", e));
}
