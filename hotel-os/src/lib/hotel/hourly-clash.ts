// Room khaali hai ya nahi — ghante wala stay (hourly) aur purani raat wali booking ek doosre ko yahin dekhte hain.
// lib/hotel/index.ts (findClash) isse import karta hai, isliye yeh file us file se kuch import nahi karti.
import type { Prisma } from "@prisma/client";
import { istAt, istShortDay, istTime } from "./hourly-calc";

type Tx = Prisma.TransactionClient;

const DAY_MS = 86_400_000;
// Ghante wala stay jo room rokta hai
export const HOURLY_ACTIVE = ["RESERVED", "CHECKED_IN"] as const;
const NIGHT_ACTIVE = ["RESERVED", "CHECKED_IN"] as const;
// OTA (iCal) ki booking room rokti hai — jab tak yahan us guest ki booking na bani ho (lib/hotel ka BLOCK_BUSY)
const EXT_BUSY: Prisma.ExternalBlockWhereInput = {
  OR: [{ bookingId: null }, { booking: { is: { status: { in: ["CANCELLED", "NO_SHOW"] } } } }],
};

const dk = (d: Date) => d.toISOString().slice(0, 10);
const okTime = (t: string | null | undefined, fallback: string) => (t && /^\d{2}:\d{2}$/.test(t) ? t : fallback);

export type HotelTimes = { checkInTime: string; checkOutTime: string };

// Hotel ka check-in / check-out samay (Settings) — purani booking ka asli samay isi se
export async function hotelTimes(tx: Tx, restaurantId: string): Promise<HotelTimes> {
  const r = await tx.restaurant.findUnique({ where: { id: restaurantId }, select: { checkInTime: true, checkOutTime: true } });
  return { checkInTime: okTime(r?.checkInTime, "12:00"), checkOutTime: okTime(r?.checkOutTime, "11:00") };
}

// Raat wali booking (sirf dates) ka asli samay — check-in din hotel ke check-in time se, check-out din check-out time tak
export function nightWindow(checkIn: Date, checkOut: Date, t: HotelTimes) {
  return { start: istAt(dk(checkIn), t.checkInTime), end: istAt(dk(checkOut), t.checkOutTime) };
}

// Ruka hua guest kam se kam abhi tak room mein hai (der ho gayi toh bhi)
const stillIn = (end: Date, now: Date) => (end.getTime() > now.getTime() + 60_000 ? end : new Date(now.getTime() + 60_000));

// Purani booking banate / badalte waqt (findClash): in dino ke samay mein is room mein koi ghante wala guest?
export async function hourlyClashForNights(tx: Tx, roomId: string, checkIn: Date, checkOut: Date, now = new Date()) {
  // Pehle mote taur par (ek din aage-peeche) — koi ghante wala nahi toh aage kuch nahi
  const rows = await tx.hourlyStay.findMany({
    where: {
      roomId,
      status: { in: [...HOURLY_ACTIVE] },
      startAt: { lt: new Date(checkOut.getTime() + DAY_MS) },
      OR: [{ endAt: { gt: new Date(checkIn.getTime() - DAY_MS) } }, { status: "CHECKED_IN" }],
    },
    orderBy: { startAt: "asc" },
    take: 50,
    select: { stayNumber: true, guestId: true, startAt: true, endAt: true, status: true, restaurantId: true },
  });
  if (!rows.length) return null;
  const w = nightWindow(checkIn, checkOut, await hotelTimes(tx, rows[0].restaurantId));
  for (const s of rows) {
    const end = s.status === "CHECKED_IN" ? stillIn(s.endAt, now) : s.endAt;
    if (s.startAt < w.end && end > w.start) {
      const guest = await tx.guest.findUnique({ where: { id: s.guestId }, select: { name: true } });
      const name = guest?.name ?? "guest";
      return {
        bookingNumber: s.stayNumber,
        checkIn: s.startAt,
        checkOut: s.endAt,
        guest: { name },
        text: `Room has an hourly stay on ${istShortDay(s.startAt)}, ${istTime(s.startAt)} – ${istTime(s.endAt)} (${s.stayNumber}, ${name})`,
      };
    }
  }
  return null;
}

// Purani booking form ki room list (availability): in dino mein kaunse rooms ghante wale guest se ruke hain
export async function hourlyBusyForNights(tx: Tx, roomIds: string[], checkIn: Date, checkOut: Date, now = new Date()) {
  if (!roomIds.length) return [];
  const rows = await tx.hourlyStay.findMany({
    where: {
      roomId: { in: roomIds },
      status: { in: [...HOURLY_ACTIVE] },
      startAt: { lt: new Date(checkOut.getTime() + DAY_MS) },
      OR: [{ endAt: { gt: new Date(checkIn.getTime() - DAY_MS) } }, { status: "CHECKED_IN" }],
    },
    select: { roomId: true, startAt: true, endAt: true, status: true, restaurantId: true },
  });
  if (!rows.length) return [];
  const w = nightWindow(checkIn, checkOut, await hotelTimes(tx, rows[0].restaurantId));
  return rows.filter((s) => s.startAt < w.end && (s.status === "CHECKED_IN" ? stillIn(s.endAt, now) : s.endAt) > w.start).map((s) => s.roomId);
}

// Ghante wala stay banate / badhate waqt: start–end mein kaunse rooms ruke hain, aur kyun (room list pe dikhta hai)
export async function hourlyBusy(
  tx: Tx,
  o: { restaurantId: string; roomIds: string[]; start: Date; end: Date; excludeStayId?: string; now?: Date }
): Promise<Map<string, string>> {
  const now = o.now ?? new Date();
  const busy = new Map<string, string>();
  if (!o.roomIds.length) return busy;
  const put = (roomId: string, why: string) => {
    if (!busy.has(roomId)) busy.set(roomId, why);
  };
  const sameDay = (d: Date) => istShortDay(d) === istShortDay(o.start);
  const at = (d: Date) => (sameDay(d) ? istTime(d) : `${istShortDay(d)}, ${istTime(d)}`);

  // 1) Doosre ghante wale guest
  const stays = await tx.hourlyStay.findMany({
    where: {
      roomId: { in: o.roomIds },
      status: { in: [...HOURLY_ACTIVE] },
      startAt: { lt: o.end },
      OR: [{ endAt: { gt: o.start } }, { status: "CHECKED_IN" }],
      ...(o.excludeStayId ? { id: { not: o.excludeStayId } } : {}),
    },
    orderBy: { startAt: "asc" },
    select: { roomId: true, startAt: true, endAt: true, status: true },
  });
  for (const s of stays) {
    if (s.status === "CHECKED_IN") {
      if (stillIn(s.endAt, now) <= o.start) continue;
      put(s.roomId, s.endAt < now ? "Hourly guest still in" : `Hourly guest till ${at(s.endAt)}`);
    } else if (s.endAt > o.start) {
      put(s.roomId, `Hourly booking ${at(s.startAt)} – ${at(s.endAt)}`);
    }
  }

  // 2) Purani (raat wali) bookings — check-in din hotel ke check-in time se, check-out din check-out time tak
  const times = await hotelTimes(tx, o.restaurantId);
  const firstDay = new Date(new Date(`${dk(new Date(o.start.getTime() + 5.5 * 3600_000))}T00:00:00.000Z`).getTime() - DAY_MS);
  const lastDay = new Date(new Date(`${dk(new Date(o.end.getTime() + 5.5 * 3600_000))}T00:00:00.000Z`).getTime() + DAY_MS);
  const nights = await tx.booking.findMany({
    where: {
      roomId: { in: o.roomIds },
      checkIn: { lte: lastDay },
      // Andar wala guest check-out date nikalne ke baad bhi room mein ho sakta hai — usse hamesha gino
      OR: [{ status: { in: [...NIGHT_ACTIVE] }, checkOut: { gte: firstDay } }, { status: "CHECKED_IN" }],
    },
    select: { roomId: true, checkIn: true, checkOut: true, status: true },
  });
  for (const b of nights) {
    const w = nightWindow(b.checkIn, b.checkOut, times);
    if (b.status === "CHECKED_IN") {
      // Guest andar hai — jaane tak room unka
      if (stillIn(w.end, now) > o.start) put(b.roomId, "Room guest staying");
    } else if (w.start < o.end && w.end > o.start) {
      put(b.roomId, w.start > o.start ? `Room booked from ${at(w.start)}` : "Room booked");
    }
  }

  // 3) OTA (iCal) se aayi bookings
  const ext = await tx.externalBlock.findMany({
    where: { roomId: { in: o.roomIds }, start: { lte: lastDay }, end: { gte: firstDay }, ...EXT_BUSY },
    select: { roomId: true, start: true, end: true },
  });
  for (const e of ext) {
    const w = nightWindow(e.start, e.end, times);
    if (w.start < o.end && w.end > o.start) put(e.roomId, "Booked on another site");
  }

  // 4) Website guest payment kar raha hai — room 15 minute ke liye ruka hai (lib/hotel/hold.ts)
  const holds = await tx.bookingRequest.findMany({
    where: { roomId: { in: o.roomIds }, status: "PENDING", holdUntil: { gt: now }, checkIn: { lte: lastDay }, checkOut: { gte: firstDay } },
    select: { roomId: true, checkIn: true, checkOut: true },
  });
  for (const h of holds) {
    const w = nightWindow(h.checkIn, h.checkOut, times);
    if (h.roomId && w.start < o.end && w.end > o.start) put(h.roomId, "Held for a website guest (paying now)");
  }
  return busy;
}
