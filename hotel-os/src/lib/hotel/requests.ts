import { randomBytes } from "crypto";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { ACTIVE_BOOKING, BLOCK_BUSY, money } from "@/lib/hotel";
import { TAX_SELECT, roomTax, type TaxSettings } from "@/lib/hotel/tax";
import { heldRoomIds } from "@/lib/hotel/hold";

// QR se customer booking — token, khaali rooms, andaaze ka hisaab

// QR / guest link ka address — live pe aadant28.in (NEXT_PUBLIC_APP_URL)
export function appOrigin(request: Request) {
  return (process.env.NEXT_PUBLIC_APP_URL || new URL(request.url).origin).replace(/\/$/, "");
}

export function newToken(bytes = 12) {
  return randomBytes(bytes).toString("base64url");
}

const HOTEL_SELECT = {
  select: { id: true, name: true, logo: true, address: true, city: true, phone: true, checkInTime: true, checkOutTime: true, ...TAX_SELECT },
} as const;
const LIVE_OUTLET = { isActive: true, restaurant: { isActive: true, businessType: "HOTEL" as const } };

export type QrEntry = NonNullable<Awaited<ReturnType<typeof resolveEntry>>>;

// QR ka token kis cheez ka hai — booking QR (Reception 1...), room ka QR, ya purana akela booking QR.
// Band QR / band hotel / band room = null
export async function resolveEntry(token: string) {
  if (!/^[A-Za-z0-9_-]{8,40}$/.test(token)) return null;

  const qr = await db.bookingQr.findFirst({
    where: { token, isActive: true, outlet: LIVE_OUTLET },
    include: { outlet: { include: { restaurant: HOTEL_SELECT } } },
  });
  if (qr) return { outlet: qr.outlet, label: qr.label, room: null, qrId: qr.id as string | null };

  const room = await db.room.findFirst({
    where: { qrToken: token, isActive: true, outlet: LIVE_OUTLET },
    include: { outlet: { include: { restaurant: HOTEL_SELECT } } },
  });
  if (room) {
    // Guest ruka hai toh ye QR room service ka (booking ka nahi)
    const stay = await db.booking.findFirst({ where: { roomId: room.id, status: "CHECKED_IN" }, select: { id: true } });
    return {
      outlet: room.outlet,
      label: `Room ${room.number}`,
      room: { id: room.id, number: room.number, roomTypeId: room.roomTypeId, occupied: !!stay },
      qrId: null,
    };
  }

  // Pehle wala akela QR (outlet pe token) — chhapa hua ho toh chalta rahe
  const outlet = await db.outlet.findFirst({ where: { bookingQrToken: token, ...LIVE_OUTLET }, include: { restaurant: HOTEL_SELECT } });
  return outlet ? { outlet, label: "Reception", room: null, qrId: null } : null;
}

// In dates pe har room ka khaali/nahi (maintenance wale nahi dikhte)
export async function freeRooms(outletId: string, checkIn: Date, checkOut: Date, db0: Prisma.TransactionClient | typeof db = db) {
  const [rooms, clashes] = await Promise.all([
    db0.room.findMany({
      where: { outletId, isActive: true, status: { not: "MAINTENANCE" } },
      select: { id: true, number: true, floor: true, roomTypeId: true },
    }),
    db0.booking.findMany({
      where: { outletId, status: { in: [...ACTIVE_BOOKING] }, checkIn: { lt: checkOut }, checkOut: { gt: checkIn } },
      select: { roomId: true },
    }),
  ]);
  // OTA (iCal) se aayi bookings bhi
  const external = await db0.externalBlock.findMany({ where: { start: { lt: checkOut }, end: { gt: checkIn }, roomId: { in: rooms.map((r) => r.id) }, ...BLOCK_BUSY }, select: { roomId: true } });
  // Website guest ke payment ke liye ruke rooms
  const held = await heldRoomIds(db0 as Prisma.TransactionClient, rooms.map((r) => r.id), checkIn, checkOut);
  const busy = new Set([...clashes.map((c) => c.roomId), ...external.map((e) => e.roomId), ...held]);
  return rooms
    .filter((r) => !busy.has(r.id))
    .sort((a, b) => a.number.localeCompare(b.number, undefined, { numeric: true }));
}

// Customer ko dikhane wala andaaza — raat-raat ka rate (calendar) + service charge + GST (extra charges baad mein)
// meals — meal plan ka poora hissa (room tariff mein, GST slab bhi usi se)
export function quote(rates: number[], tax: TaxSettings, meals = 0) {
  const nights = Math.max(1, rates.length);
  const room = money(rates.reduce((s, r) => s + r, 0) + meals);
  const t = roomTax(room, nights, tax);
  return { nights, room, servicePercent: t.servicePercent, service: t.roomService, taxPercent: t.taxPercent, tax: t.taxAmount, total: t.roomTotal };
}
