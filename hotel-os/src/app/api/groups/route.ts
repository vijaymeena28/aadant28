import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { jsonError, requireAuth } from "@/lib/api";
import { nextSeq } from "@/lib/counter";
import { HotelError, PAY_METHODS, clashMessage, cleanPhone, dateKey, findClash, lockRoom, nightsBetween, parseDateKey, today } from "@/lib/hotel";
import { nightlyRates, toStored } from "@/lib/hotel/rates";
import { queueBookingWhatsApp } from "@/lib/hotel/wa-messages";
import { otaCountsChanged } from "@/lib/hotel/ota-counts";

// Group / company booking — ek group mein kai rooms (shaadi, tour, company). Har room ki alag booking, group se judi.

export async function GET() {
  try {
    const auth = await requireAuth("frontdesk");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const groups = await db.bookingGroup.findMany({ where: { outletId: ctx.outletId }, orderBy: { createdAt: "desc" }, take: 100 });
    const bookings = await db.booking.findMany({
      where: { groupId: { in: groups.map((g) => g.id) } },
      select: { groupId: true, status: true, checkIn: true, checkOut: true },
    });
    return NextResponse.json({
      success: true,
      data: groups.map((g) => {
        const mine = bookings.filter((b) => b.groupId === g.id);
        const live = mine.filter((b) => b.status !== "CANCELLED" && b.status !== "NO_SHOW");
        return {
          id: g.id,
          groupNumber: g.groupNumber,
          name: g.name,
          companyName: g.companyName,
          contactName: g.contactName,
          contactPhone: g.contactPhone,
          rooms: live.length,
          checkIn: live[0] ? dateKey(live.reduce((m, b) => (b.checkIn < m ? b.checkIn : m), live[0].checkIn)) : null,
          checkOut: live[0] ? dateKey(live.reduce((m, b) => (b.checkOut > m ? b.checkOut : m), live[0].checkOut)) : null,
          status: !live.length ? "CANCELLED" : live.every((b) => b.status === "CHECKED_OUT") ? "CHECKED_OUT" : live.some((b) => b.status === "CHECKED_IN") ? "CHECKED_IN" : "RESERVED",
          billNumber: g.billNumber,
        };
      }),
    });
  } catch (error) {
    console.error("List groups error:", error);
    return jsonError("Something went wrong", 500);
  }
}

const schema = z.object({
  name: z.string().trim().min(2, "Give the group a name").max(80),
  companyName: z.string().trim().max(120).optional(),
  companyGstin: z
    .string()
    .trim()
    .toUpperCase()
    .refine((v) => v === "" || /^[0-9]{2}[A-Z0-9]{10}[0-9A-Z]{3}$/.test(v), "GSTIN looks wrong (15 characters)")
    .optional(),
  companyAddress: z.string().trim().max(300).optional(),
  contactName: z.string().trim().min(2, "Enter the contact person").max(80),
  contactPhone: z.string().max(20),
  checkIn: z.string(),
  checkOut: z.string(),
  roomIds: z.array(z.string().min(1)).min(1, "Choose at least one room").max(100),
  adultsPerRoom: z.coerce.number().int().min(1).max(10).default(2),
  source: z.enum(["PHONE", "AGENT", "ONLINE", "WALK_IN", "OTHER"]).default("PHONE"),
  notes: z.string().trim().max(500).optional(),
  advance: z.object({ amount: z.coerce.number().min(0).max(10000000), method: z.enum(PAY_METHODS) }).optional(),
});

export async function POST(request: Request) {
  try {
    const auth = await requireAuth("frontdesk");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError(parsed.error.issues[0]?.message || "Invalid details", 400);
    const d = parsed.data;

    const phone = cleanPhone(d.contactPhone);
    if (!phone) return jsonError("Please enter a valid 10-digit mobile number", 400);
    const checkIn = parseDateKey(d.checkIn);
    const checkOut = parseDateKey(d.checkOut);
    if (!checkIn || !checkOut || checkOut <= checkIn) return jsonError("Choose valid dates", 400);
    if (checkIn < today()) return jsonError("Check-in date cannot be in the past", 400);
    if (nightsBetween(checkIn, checkOut) > 90) return jsonError("A booking can be for at most 90 nights", 400);
    const roomIds = Array.from(new Set(d.roomIds)).sort();

    const group = await db.$transaction(async (tx) => {
      // Saare rooms lock — hamesha same order (deadlock na ho)
      for (const id of roomIds) await lockRoom(tx, id);
      const rooms = await tx.room.findMany({ where: { id: { in: roomIds }, outletId: ctx.outletId, isActive: true }, include: { roomType: true } });
      if (rooms.length !== roomIds.length) throw new HotelError("One of the rooms was not found", 404);
      for (const r of rooms) {
        const clash = await findClash(tx, r.id, checkIn, checkOut);
        if (clash) throw new HotelError(`Room ${r.number}: ${clashMessage(clash)}`, 409);
      }

      const guest = await tx.guest.upsert({
        where: { restaurantId_phone: { restaurantId: ctx.restaurantId, phone } },
        create: { restaurantId: ctx.restaurantId, phone, name: d.contactName },
        update: { name: d.contactName },
      });
      const gSeq = await nextSeq(tx, `group:${ctx.outletId}`);
      const g = await tx.bookingGroup.create({
        data: {
          restaurantId: ctx.restaurantId,
          outletId: ctx.outletId,
          groupNumber: `G-${String(gSeq).padStart(4, "0")}`,
          name: d.name,
          companyName: d.companyName || null,
          companyGstin: d.companyGstin || null,
          companyAddress: d.companyAddress || null,
          contactName: d.contactName,
          contactPhone: phone,
          notes: d.notes || null,
          createdById: ctx.userId,
        },
      });

      let firstBookingId: string | null = null;
      for (const r of rooms.sort((a, b) => a.number.localeCompare(b.number, undefined, { numeric: true }))) {
        const cal = await nightlyRates(tx, r.roomTypeId, checkIn, checkOut);
        const seq = await nextSeq(tx, `booking:${ctx.outletId}`);
        const b = await tx.booking.create({
          data: {
            restaurantId: ctx.restaurantId,
            outletId: ctx.outletId,
            bookingNumber: `BK-${String(seq).padStart(4, "0")}`,
            guestId: guest.id,
            roomId: r.id,
            roomTypeId: r.roomTypeId,
            groupId: g.id,
            status: "RESERVED",
            source: d.source,
            checkIn,
            checkOut,
            adults: Math.min(d.adultsPerRoom, r.roomType.maxAdults + 2),
            ratePerNight: cal[0]?.rate ?? r.roomType.baseRate,
            nightRates: cal.length ? toStored(cal) : undefined,
            extraBedRate: r.roomType.extraBedRate,
            notes: `${g.groupNumber} · ${d.name}`,
            createdById: ctx.userId,
          },
        });
        firstBookingId ??= b.id;
      }
      // Advance — pehle room ki booking pe (group bill mein sab ek saath dikhta hai)
      if (d.advance && d.advance.amount > 0 && firstBookingId) {
        await tx.bookingPayment.create({
          data: { bookingId: firstBookingId, amount: d.advance.amount, method: d.advance.method, note: `Group advance (${g.groupNumber})`, createdById: ctx.userId },
        });
      }
      return { ...g, firstBookingId };
    }, { timeout: 30000 });

    // Group ka ek hi confirm message — saare rooms us mein
    queueBookingWhatsApp(group.firstBookingId, "BOOKING_CONFIRM");
    // Room ki ginti badli — OTA par ginti (haath wali) dobara
    otaCountsChanged(ctx.outletId);
    return NextResponse.json({ success: true, data: { id: group.id, groupNumber: group.groupNumber, firstBookingId: group.firstBookingId } });
  } catch (error) {
    if (error instanceof HotelError) return jsonError(error.message, error.status);
    console.error("Create group error:", error);
    return jsonError("Something went wrong", 500);
  }
}
