import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { jsonError, requireAuth } from "@/lib/api";
import { BLOCK_BUSY, dateKey, today } from "@/lib/hotel";
import { mealsOf } from "@/lib/hotel/meal-plans";

// Room board — har room ka haal + aaj aane/jaane wale
export async function GET() {
  try {
    const auth = await requireAuth("frontdesk");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const now = today();

    const [rooms, inHouse, arrivals] = await Promise.all([
      db.room.findMany({
        where: { outletId: ctx.outletId, isActive: true },
        select: { id: true, number: true, floor: true, status: true, note: true, roomType: { select: { name: true } } },
      }),
      db.booking.findMany({
        where: { outletId: ctx.outletId, status: "CHECKED_IN" },
        select: { id: true, roomId: true, checkIn: true, checkOut: true, adults: true, children: true, mealPlan: true, guest: { select: { name: true, phone: true } } },
      }),
      // Aaj ya pehle ki booking jo abhi tak aayi nahi
      db.booking.findMany({
        where: { outletId: ctx.outletId, status: "RESERVED", checkIn: { lte: now } },
        orderBy: { checkIn: "asc" },
        select: { id: true, bookingNumber: true, roomId: true, checkIn: true, checkOut: true, adults: true, children: true, mealPlan: true, preCheckinAt: true, arrivalTime: true, guest: { select: { name: true, phone: true } }, room: { select: { number: true } } },
      }),
    ]);

    // Airbnb / Booking.com ki booking jo aaj chal rahi hai aur guest ka check-in yahan abhi nahi hua
    const otaBlocks = await db.externalBlock.findMany({
      where: { roomId: { in: rooms.map((r) => r.id) }, start: { lte: now }, end: { gt: now }, ...BLOCK_BUSY },
      orderBy: { start: "asc" },
      select: { id: true, roomId: true, start: true, end: true, importId: true },
    });
    const sites = new Map(
      (await db.roomCalendarImport.findMany({ where: { id: { in: [...new Set(otaBlocks.map((b) => b.importId))] } }, select: { id: true, name: true } })).map((i) => [i.id, i.name])
    );
    const otaArrivals = otaBlocks
      .filter((b) => !inHouse.some((s) => s.roomId === b.roomId))
      .map((b) => ({
        blockId: b.id,
        site: sites.get(b.importId) ?? "Other site",
        roomId: b.roomId,
        roomNumber: rooms.find((r) => r.id === b.roomId)?.number ?? "",
        checkIn: dateKey(b.start),
        checkOut: dateKey(b.end),
        late: b.start < now,
      }));

    rooms.sort((a, b) => a.number.localeCompare(b.number, undefined, { numeric: true }));
    const stayByRoom = new Map(inHouse.map((b) => [b.roomId, b]));
    const arrivalByRoom = new Map(arrivals.map((b) => [b.roomId, b]));
    const otaByRoom = new Map(otaArrivals.map((b) => [b.roomId, b]));

    const board = rooms.map((r) => {
      const stay = stayByRoom.get(r.id);
      const arrival = arrivalByRoom.get(r.id);
      return {
        id: r.id,
        number: r.number,
        floor: r.floor,
        status: r.status,
        note: r.note,
        roomType: r.roomType.name,
        stay: stay
          ? {
              bookingId: stay.id,
              guestName: stay.guest.name,
              guestPhone: stay.guest.phone,
              checkIn: dateKey(stay.checkIn),
              checkOut: dateKey(stay.checkOut),
              guests: stay.adults + stay.children,
              // Aaj jaana hai (ya der ho gayi)
              departing: stay.checkOut <= now,
            }
          : null,
        arrival: arrival ? { bookingId: arrival.id, guestName: arrival.guest.name } : null,
        ota: otaByRoom.get(r.id) ?? null,
      };
    });

    // Aaj kitchen mein kitne log — nashta: kal raat ruke (andar wale); dopahar / raat: aaj raat rukne wale (andar + aaj aane wale)
    const meals = { breakfast: 0, lunch: 0, dinner: 0 };
    for (const b of inHouse) {
      const m = mealsOf(b.mealPlan);
      const guests = b.adults + b.children;
      if (m.breakfast && b.checkIn < now) meals.breakfast += guests;
      if (b.checkOut > now) {
        if (m.lunch) meals.lunch += guests;
        if (m.dinner) meals.dinner += guests;
      }
    }
    for (const b of arrivals) {
      if (b.checkIn.getTime() !== now.getTime()) continue;
      const m = mealsOf(b.mealPlan);
      const guests = b.adults + b.children;
      if (m.lunch) meals.lunch += guests;
      if (m.dinner) meals.dinner += guests;
    }

    const count = (s: string) => rooms.filter((r) => r.status === s).length;
    const sellable = rooms.length - count("MAINTENANCE");
    const occupied = count("OCCUPIED");

    return NextResponse.json({
      success: true,
      data: {
        today: dateKey(now),
        rooms: board,
        stats: {
          total: rooms.length,
          occupied,
          available: count("AVAILABLE"),
          cleaning: count("CLEANING"),
          maintenance: count("MAINTENANCE"),
          occupancy: sellable > 0 ? Math.round((occupied / sellable) * 100) : 0,
          arrivals: arrivals.length + otaArrivals.length,
          departures: inHouse.filter((b) => b.checkOut <= now).length,
        },
        arrivals: arrivals.map((a) => ({
          bookingId: a.id,
          bookingNumber: a.bookingNumber,
          guestName: a.guest.name,
          guestPhone: a.guest.phone,
          roomNumber: a.room.number,
          checkIn: dateKey(a.checkIn),
          late: a.checkIn < now,
          // Online check-in ho gaya — sirf chaabi deni hai
          preCheckin: !!a.preCheckinAt,
          arrivalTime: a.arrivalTime,
        })),
        otaArrivals,
        meals,
        departures: inHouse
          .filter((b) => b.checkOut <= now)
          .map((b) => ({
            bookingId: b.id,
            guestName: b.guest.name,
            roomNumber: rooms.find((r) => r.id === b.roomId)?.number ?? "",
            checkOut: dateKey(b.checkOut),
            late: b.checkOut < now,
          })),
      },
    });
  } catch (error) {
    console.error("Hotel board error:", error);
    return jsonError("Something went wrong", 500);
  }
}
