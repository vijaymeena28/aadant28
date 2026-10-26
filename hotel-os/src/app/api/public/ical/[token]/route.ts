import { db } from "@/lib/db";
import { BLOCK_BUSY, addDays, today } from "@/lib/hotel";
import { buildIcs } from "@/lib/hotel/ical";

// Room ka calendar (.ics) — Airbnb / Booking.com / Agoda mein "import calendar" pe ye link daalo.
// Guest ka naam nahi jaata — sirf "Booked". Doosri OTA ki bookings bhi (taaki har site pe room band dikhe)
export async function GET(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const clean = token.replace(/\.ics$/, "");
  if (!/^[A-Za-z0-9_-]{8,40}$/.test(clean)) return new Response("Not found", { status: 404 });
  const room = await db.room.findFirst({
    where: { icalToken: clean, isActive: true, outlet: { isActive: true, restaurant: { isActive: true, businessType: "HOTEL" } } },
    select: { id: true, number: true, outlet: { select: { restaurant: { select: { name: true } } } } },
  });
  if (!room) return new Response("Not found", { status: 404 });

  const from = addDays(today(), -30);
  const [bookings, blocks] = await Promise.all([
    db.booking.findMany({ where: { roomId: room.id, status: { in: ["RESERVED", "CHECKED_IN"] }, checkOut: { gt: from } }, select: { id: true, checkIn: true, checkOut: true } }),
    db.externalBlock.findMany({ where: { roomId: room.id, end: { gt: from }, ...BLOCK_BUSY }, select: { id: true, start: true, end: true } }),
  ]);
  const ics = buildIcs(`${room.outlet.restaurant.name} · Room ${room.number}`, [
    ...bookings.map((b) => ({ uid: `${b.id}@aadant28`, start: b.checkIn, end: b.checkOut, summary: "Booked" })),
    ...blocks.map((b) => ({ uid: `${b.id}@aadant28-ext`, start: b.start, end: b.end, summary: "Booked" })),
  ]);
  return new Response(ics, {
    headers: { "Content-Type": "text/calendar; charset=utf-8", "Cache-Control": "no-store", "Content-Disposition": `inline; filename="room-${room.number}.ics"` },
  });
}
