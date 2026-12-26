import { after } from "next/server";
import { db } from "@/lib/db";
import { deleteIdPhotoBlobs } from "@/lib/hotel/id-photo-store";

// Guest ki ID photo — check-out (ya request reject / cancel) ke 30 din baad delete. Baaki jaankari (naam, ID number, booking) rehti hai.
// Chalti booking ki photo kabhi nahi hatti.
export const ID_PHOTO_DAYS = 30;
const DAY_MS = 86_400_000;
const PAGE = 500;
// Ek baar mein itni hi photo dekho (cron roz chalta hai, dashboard se bhi ghante mein ek baar) — function lamba na chale
const MAX_PER_RUN = 20_000;

export async function purgeOldIdPhotos() {
  const cutoff = new Date(Date.now() - ID_PHOTO_DAYS * DAY_MS);
  let deleted = 0;
  let seen = 0;
  let cursor: string | undefined;

  // Purani photo id ke kram mein, 500-500 karke — pehle "take: 500" bina kram ke tha: rakhne wali 500 photo aage aa
  // jaati toh baaki kabhi dekhi hi nahi jaati thi
  while (seen < MAX_PER_RUN) {
    const docs = await db.guestDocument.findMany({
      where: { createdAt: { lt: cutoff }, ...(cursor ? { id: { gt: cursor } } : {}) },
      orderBy: { id: "asc" },
      // QR request ki photo, ya pre check-in (seedha booking) ki
      select: { id: true, bookingId: true, blobUrl: true, request: { select: { status: true, updatedAt: true, bookingId: true, checkIn: true } } },
      take: PAGE,
    });
    if (!docs.length) break;
    seen += docs.length;
    cursor = docs[docs.length - 1].id;

    const bookings = await db.booking.findMany({
      where: { id: { in: docs.map((d) => d.bookingId ?? d.request?.bookingId).filter((x): x is string => !!x) } },
      select: { id: true, status: true, checkOut: true, checkedOutAt: true, cancelledAt: true, updatedAt: true },
    });
    const byId = new Map(bookings.map((b) => [b.id, b]));

    const old = docs.filter((d) => {
      const bid = d.bookingId ?? d.request?.bookingId;
      const b = bid ? byId.get(bid) : null;
      if (b) {
        // Guest abhi ruka hai — photo rakho
        if (b.status === "CHECKED_IN") return false;
        // RESERVED: aage ki booking ki photo rakho; par jiski check-out date 30 din pehle nikal gayi (kabhi no-show
        // mark nahi hui) uski hamesha ke liye mat rakho
        if (b.status === "RESERVED") return b.checkOut < cutoff;
        const ended = b.checkedOutAt ?? b.cancelledAt ?? b.updatedAt;
        return ended < cutoff;
      }
      // Booking hi nahi mili (pre check-in wali booking delete) — purani photo hata do
      if (!d.request) return true;
      // Pending request jis pe kisi ne kabhi kuch nahi kiya — aane ki date 30 din pehle nikal gayi toh photo hatao
      if (d.request.status === "PENDING") return d.request.checkIn < cutoff;
      // Booking bani hi nahi (reject / cancel) — request ka aakhri badlav 30 din purana
      return d.request.updatedAt < cutoff;
    });
    if (old.length) {
      const { count } = await db.guestDocument.deleteMany({ where: { id: { in: old.map((d) => d.id) } } });
      // Blob mein rakhi (taale wali) photo bhi hatao
      await deleteIdPhotoBlobs(old.map((d) => d.blobUrl));
      deleted += count;
    }
    if (docs.length < PAGE) break;
  }
  return deleted;
}

// Dashboard khulte waqt bhi (ghante mein ek baar) — cron na chale toh bhi photo purani na rahe
let lastRun = 0;
export function purgeSoon() {
  if (Date.now() - lastRun < 60 * 60_000) return;
  lastRun = Date.now();
  const run = async () => {
    try {
      await purgeOldIdPhotos();
    } catch (e) {
      console.error("ID photo cleanup error:", e);
    }
  };
  // after() — jawab jaane ke baad bhi Vercel function ko safai poori hone tak chalne deta hai. Pehle yeh bina after ke
  // chalti thi: jawab jaate hi function ruk jaata tha aur beech ki database query toot ke galti (alert email) deti thi
  try {
    after(run);
  } catch {
    void run(); // request ke bahar se bulaya gaya
  }
}
