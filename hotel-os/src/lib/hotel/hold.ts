// Website se "pay karke book" — payment hone tak room ruka rehta hai (booking_requests.holdUntil).
// Hold = request PENDING + roomId + holdUntil aage ka samay. Samay nikalte hi room apne aap khula (koi safai nahi chahiye).
// lib/hotel/index.ts (findClash) isse import karta hai, isliye yeh file us file se kuch import nahi karti.
import type { Prisma } from "@prisma/client";
import { istTime } from "./hourly-calc";

type Tx = Prisma.TransactionClient;

export const HOLD_MINUTES = 15;
// Ek hotel mein ek saath itne hi room ruk sakte hain — koi nakli request bhej-bhej kar saare room na rok de
export const MAX_HOLDS_AT_ONCE = 3;

const active = (now: Date): Prisma.BookingRequestWhereInput => ({ status: "PENDING", holdUntil: { gt: now } });

// In dates pe ye room kisi website guest ke payment ke liye ruka hai? (findClash jaisa jawab)
export async function holdClash(tx: Tx, roomId: string, checkIn: Date, checkOut: Date, excludeRequestId?: string, now = new Date()) {
  const h = await tx.bookingRequest.findFirst({
    where: { roomId, ...active(now), checkIn: { lt: checkOut }, checkOut: { gt: checkIn }, ...(excludeRequestId ? { id: { not: excludeRequestId } } : {}) },
    select: { checkIn: true, checkOut: true, guestName: true, holdUntil: true },
  });
  if (!h || !h.holdUntil) return null;
  return {
    bookingNumber: "Website",
    checkIn: h.checkIn,
    checkOut: h.checkOut,
    guest: { name: h.guestName },
    text: `Room is held for a website guest who is paying right now (${h.guestName}). It frees up by itself at ${istTime(h.holdUntil)} if the payment does not come.`,
  };
}

// In dates pe ruke hue rooms (room list ke liye)
export async function heldRoomIds(tx: Tx, roomIds: string[], checkIn: Date, checkOut: Date, now = new Date()) {
  if (!roomIds.length) return [];
  const rows = await tx.bookingRequest.findMany({
    where: { roomId: { in: roomIds }, ...active(now), checkIn: { lt: checkOut }, checkOut: { gt: checkIn } },
    select: { roomId: true },
  });
  return rows.map((r) => r.roomId).filter((x): x is string => !!x);
}

// Is hotel (property) mein abhi kitne room ruke hain
export function activeHolds(tx: Tx, outletId: string, now = new Date()) {
  return tx.bookingRequest.count({ where: { outletId, ...active(now) } });
}
