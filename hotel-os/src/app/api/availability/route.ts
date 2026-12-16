import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { jsonError, requireAuth } from "@/lib/api";
import { ACTIVE_BOOKING, BLOCK_BUSY, parseDateKey } from "@/lib/hotel";
import { hourlyBusyForNights } from "@/lib/hotel/hourly-clash";

// In dates pe kaunse rooms khaali — booking form ki room list
// ?checkIn=2026-10-08&checkOut=2026-10-10&exclude=<bookingId> (booking badalte waqt apni booking na gine)
export async function GET(request: Request) {
  try {
    const auth = await requireAuth("frontdesk");
    if (auth.error) return auth.error;
    const { ctx } = auth;

    const url = new URL(request.url);
    const checkIn = parseDateKey(url.searchParams.get("checkIn"));
    const checkOut = parseDateKey(url.searchParams.get("checkOut"));
    const exclude = url.searchParams.get("exclude") || undefined;
    if (!checkIn || !checkOut || checkOut <= checkIn) return jsonError("Please choose valid dates", 400);

    const [rooms, clashes] = await Promise.all([
      db.room.findMany({
        where: { outletId: ctx.outletId, isActive: true },
        select: { id: true, number: true, floor: true, status: true, roomTypeId: true },
      }),
      db.booking.findMany({
        where: {
          outletId: ctx.outletId,
          status: { in: [...ACTIVE_BOOKING] },
          checkIn: { lt: checkOut },
          checkOut: { gt: checkIn },
          ...(exclude ? { id: { not: exclude } } : {}),
        },
        select: { roomId: true },
      }),
    ]);

    // OTA (iCal) se aayi bookings bhi
    // ?block= — OTA guest ka check-in: usi OTA booking ko busy mat gino
    const block = url.searchParams.get("block");
    const external = await db.externalBlock.findMany({
      where: { start: { lt: checkOut }, end: { gt: checkIn }, roomId: { in: rooms.map((r) => r.id) }, ...BLOCK_BUSY, ...(block ? { id: { not: block } } : {}) },
      select: { roomId: true },
    });
    // Ghante wale guest (hourly stay) — in dino ke samay mein
    const hourly = await hourlyBusyForNights(db, rooms.map((r) => r.id), checkIn, checkOut);
    const busy = new Set([...clashes.map((c) => c.roomId), ...external.map((e) => e.roomId), ...hourly]);
    rooms.sort((a, b) => a.number.localeCompare(b.number, undefined, { numeric: true }));

    return NextResponse.json({
      success: true,
      data: rooms.map((r) => ({ ...r, free: !busy.has(r.id) })),
    });
  } catch (error) {
    console.error("Availability error:", error);
    return jsonError("Something went wrong", 500);
  }
}
