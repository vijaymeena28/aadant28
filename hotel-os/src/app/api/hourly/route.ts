import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { jsonError, requireAuth } from "@/lib/api";
import { canAccess } from "@/lib/permissions";
import { nextSeq } from "@/lib/counter";
import { HotelError, ID_TYPES, PAY_METHODS, cleanPhone, lockRoom, parseDateKey } from "@/lib/hotel";
import { canGiveDiscount } from "@/lib/hotel/discount";
import { TAX_SELECT, readTax } from "@/lib/hotel/tax";
import { HOURLY_SOURCES, hourlySetting, viewsOf } from "@/lib/hotel/hourly";
import { hotelTimes, hourlyBusy, nightWindow } from "@/lib/hotel/hourly-clash";
import { istAt, istDayKey, slabFor } from "@/lib/hotel/hourly-calc";

// Ghante wale stays (hourly / short stay) — purani bookings se alag page. ?date=YYYY-MM-DD (IST, khaali = aaj)
const DAY_MS = 86_400_000;

export async function GET(request: Request) {
  try {
    const auth = await requireAuth("frontdesk");
    if (auth.error) return auth.error;
    const { ctx } = auth;

    const now = new Date();
    const todayKey = istDayKey(now);
    const asked = new URL(request.url).searchParams.get("date");
    const dateKey = asked && parseDateKey(asked) ? asked : todayKey;
    const dayStart = istAt(dateKey, "00:00");
    const dayEnd = new Date(dayStart.getTime() + DAY_MS);
    const dayDate = parseDateKey(dateKey)!;

    const [setting, roomTypes, rooms, rows, later, hotel, canDiscount] = await Promise.all([
      hourlySetting(ctx.outletId),
      db.roomType.findMany({
        where: { outletId: ctx.outletId, isActive: true },
        orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
        select: { id: true, name: true, baseRate: true, maxAdults: true, maxChildren: true },
      }),
      db.room.findMany({ where: { outletId: ctx.outletId, isActive: true }, select: { id: true, number: true, floor: true, status: true, roomTypeId: true } }),
      // Is din ke stays + jo pichhle din se chal rahe + (aaj) jo abhi andar hain
      db.hourlyStay.findMany({
        where: {
          outletId: ctx.outletId,
          OR: [
            { startAt: { gte: dayStart, lt: dayEnd } },
            { startAt: { lt: dayStart }, endAt: { gt: dayStart } },
            ...(dateKey === todayKey ? [{ status: "CHECKED_IN" as const }] : []),
          ],
        },
        include: { payments: true },
        orderBy: { startAt: "asc" },
      }),
      // Aage ke din ki bookings (reservation)
      db.hourlyStay.findMany({
        where: { outletId: ctx.outletId, status: "RESERVED", startAt: { gte: dayEnd } },
        include: { payments: true },
        orderBy: { startAt: "asc" },
        take: 50,
      }),
      db.restaurant.findUnique({ where: { id: ctx.restaurantId }, select: TAX_SELECT }),
      canGiveDiscount(ctx),
    ]);

    // Time-line pe purani (raat wali) bookings aur OTA bookings — grey patti, sirf dikhane ke liye
    const times = await hotelTimes(db, ctx.restaurantId);
    const roomIds = rooms.map((r) => r.id);
    const [nights, ext] = await Promise.all([
      db.booking.findMany({
        where: {
          outletId: ctx.outletId,
          checkIn: { lte: dayDate },
          // Aaj: andar wala guest check-out date ke baad bhi ruka ho toh bhi
          OR: [{ status: { in: ["RESERVED", "CHECKED_IN"] }, checkOut: { gte: dayDate } }, ...(dateKey === todayKey ? [{ status: "CHECKED_IN" as const }] : [])],
        },
        select: { roomId: true, checkIn: true, checkOut: true, status: true, bookingNumber: true, guest: { select: { name: true } } },
      }),
      db.externalBlock.findMany({
        where: {
          roomId: { in: roomIds },
          start: { lte: dayDate },
          end: { gte: dayDate },
          OR: [{ bookingId: null }, { booking: { is: { status: { in: ["CANCELLED", "NO_SHOW"] } } } }],
        },
        select: { roomId: true, start: true, end: true },
      }),
    ]);
    const blocks: { roomId: string; start: string; end: string; label: string }[] = [];
    const clip = (roomId: string, start: Date, end: Date, label: string) => {
      const s = start < dayStart ? dayStart : start;
      const e = end > dayEnd ? dayEnd : end;
      if (e > s) blocks.push({ roomId, start: s.toISOString(), end: e.toISOString(), label });
    };
    for (const b of nights) {
      const w = nightWindow(b.checkIn, b.checkOut, times);
      // Andar wala guest der tak ruka ho toh abhi tak
      const end = b.status === "CHECKED_IN" && w.end < now ? now : w.end;
      clip(b.roomId, b.status === "CHECKED_IN" ? dayStart : w.start, end, `Room booking · ${b.guest.name} (${b.bookingNumber})`);
    }
    for (const e of ext) {
      const w = nightWindow(e.start, e.end, times);
      clip(e.roomId, w.start, w.end, "Booked on another site");
    }

    rooms.sort((a, b) => a.number.localeCompare(b.number, undefined, { numeric: true }));
    const [stays, upcoming] = await Promise.all([viewsOf(rows), viewsOf(later)]);

    return NextResponse.json({
      success: true,
      data: {
        today: todayKey,
        date: dateKey,
        now: now.toISOString(),
        enabled: setting.enabled,
        rates: setting.rates,
        graceMinutes: setting.graceMinutes,
        canEditRates: canAccess(ctx.role, "rooms"),
        canDiscount,
        tax: readTax(hotel),
        roomTypes: roomTypes.map((t) => ({ ...t, baseRate: Number(t.baseRate) })),
        rooms,
        stays,
        upcoming,
        blocks,
      },
    });
  } catch (error) {
    console.error("Hourly stays list error:", error);
    return jsonError("Something went wrong", 500);
  }
}

const guestSchema = z.object({
  name: z.string().trim().min(2, "Please enter the guest's name").max(80),
  phone: z.string().max(20),
  address: z.string().trim().max(300).optional(),
  idType: z.enum(ID_TYPES).optional().or(z.literal("")),
  idNumber: z.string().trim().max(40).optional(),
});

const createSchema = z.object({
  roomId: z.string().min(1, "Please choose a room"),
  // true = guest saamne hai — abhi check-in, abhi se ghante
  walkIn: z.boolean().default(false),
  // Reservation — kis din, kis samay aayega (IST)
  date: z.string().optional(),
  time: z.string().optional(),
  hours: z.coerce.number().int().min(1, "At least 1 hour").max(24, "At most 24 hours"),
  adults: z.coerce.number().int().min(1, "At least 1 adult").max(20),
  children: z.coerce.number().int().min(0).max(20).default(0),
  // Khaali = slab ka rate
  rate: z.coerce.number().min(0).max(500000).optional(),
  source: z.enum(HOURLY_SOURCES).default("WALK_IN"),
  notes: z.string().trim().max(500).optional(),
  guest: guestSchema,
  advance: z.object({ amount: z.coerce.number().min(0).max(5000000), method: z.enum(PAY_METHODS) }).optional(),
});

// Naya ghante wala stay — walk-in (abhi check-in) ya reservation (aage ka samay)
export async function POST(request: Request) {
  try {
    const auth = await requireAuth("frontdesk");
    if (auth.error) return auth.error;
    const { ctx } = auth;

    const parsed = createSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError(parsed.error.issues[0]?.message || "Invalid details", 400);
    const d = parsed.data;

    const setting = await hourlySetting(ctx.outletId);
    if (!setting.enabled) return jsonError("Hourly stays are turned off. Turn them on in Hourly stays → Hourly rates.", 400);

    const phone = cleanPhone(d.guest.phone);
    if (!phone) return jsonError("Please enter a valid 10-digit mobile number", 400);
    // Check-in pe ID zaroori (hotel register / police verification)
    if (d.walkIn && (!d.guest.idType || !d.guest.idNumber)) return jsonError("Please enter the guest's ID proof to check in", 400);

    const now = new Date();
    let start = now;
    if (!d.walkIn) {
      if (!d.date || !parseDateKey(d.date) || !d.time || !/^([01]\d|2[0-3]):[0-5]\d$/.test(d.time)) return jsonError("Please choose the date and arrival time", 400);
      start = istAt(d.date, d.time);
      if (start.getTime() < now.getTime() - 15 * 60_000) return jsonError("This time has already passed. Choose a later time, or use Walk-in.", 400);
      if (start.getTime() > now.getTime() + 365 * DAY_MS) return jsonError("Choose a date within one year", 400);
    }
    const end = new Date(start.getTime() + d.hours * 3600_000);

    const stay = await db.$transaction(async (tx) => {
      await lockRoom(tx, d.roomId);
      const room = await tx.room.findFirst({ where: { id: d.roomId, outletId: ctx.outletId, isActive: true }, include: { roomType: true } });
      if (!room) throw new HotelError("Room not found", 404);
      if (d.walkIn && room.status !== "AVAILABLE") {
        throw new HotelError(
          room.status === "CLEANING"
            ? `Room ${room.number} is not cleaned yet. Mark it ready in Housekeeping first.`
            : `Room ${room.number} is ${room.status.toLowerCase()} right now`
        );
      }
      const busy = await hourlyBusy(tx, { restaurantId: ctx.restaurantId, roomIds: [room.id], start, end, now });
      const why = busy.get(room.id);
      if (why) throw new HotelError(`Room ${room.number} is not free for this time: ${why}`, 409);

      // Kiraya — slab se; staff ne kam likha toh ijazat chahiye
      const slab = slabFor(setting.rates, room.roomTypeId, Number(room.roomType.baseRate), d.hours);
      const rate = d.rate ?? slab.rate;
      if (rate < slab.rate && !(await canGiveDiscount(ctx, tx))) {
        throw new HotelError(`Only the owner, or staff allowed to give discounts, can set a rate below the ${slab.label} (₹${slab.rate}).`, 403);
      }

      // Purana guest (same phone) — details naye se update
      const g = d.guest;
      const guestData = {
        name: g.name,
        address: g.address || undefined,
        idType: g.idType || undefined,
        idNumber: g.idNumber || undefined,
      };
      const guest = await tx.guest.upsert({
        where: { restaurantId_phone: { restaurantId: ctx.restaurantId, phone } },
        create: { restaurantId: ctx.restaurantId, phone, ...guestData },
        update: guestData,
      });

      const seq = await nextSeq(tx, `hourly:${ctx.outletId}`);
      const created = await tx.hourlyStay.create({
        data: {
          restaurantId: ctx.restaurantId,
          outletId: ctx.outletId,
          stayNumber: `HS-${String(seq).padStart(4, "0")}`,
          guestId: guest.id,
          roomId: room.id,
          roomTypeId: room.roomTypeId,
          status: d.walkIn ? "CHECKED_IN" : "RESERVED",
          source: d.walkIn ? "WALK_IN" : d.source,
          startAt: start,
          endAt: end,
          hours: d.hours,
          adults: d.adults,
          children: d.children,
          rate,
          notes: d.notes || null,
          checkedInAt: d.walkIn ? now : null,
          createdById: ctx.userId,
        },
      });
      if (d.advance && d.advance.amount > 0) {
        await tx.hourlyPayment.create({ data: { stayId: created.id, amount: d.advance.amount, method: d.advance.method, note: "Advance", createdById: ctx.userId } });
      }
      if (d.walkIn) await tx.room.update({ where: { id: room.id }, data: { status: "OCCUPIED", statusUpdatedAt: now } });
      return { ...created, roomNumber: room.number };
    });

    return NextResponse.json({ success: true, data: { id: stay.id, stayNumber: stay.stayNumber, roomNumber: stay.roomNumber, end: stay.endAt.toISOString() } });
  } catch (error) {
    if (error instanceof HotelError) return jsonError(error.message, error.status);
    console.error("Create hourly stay error:", error);
    return jsonError("Something went wrong", 500);
  }
}
