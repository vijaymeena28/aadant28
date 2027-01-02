import { NextResponse } from "next/server";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { readRange } from "@/lib/hotel/date-range";
import { askDiscount, canGiveDiscount } from "@/lib/hotel/discount";
import { nightlyRates, sumRates, toStored } from "@/lib/hotel/rates";
import { queueBookingWhatsApp } from "@/lib/hotel/wa-messages";
import { otaCountsChanged, siteChangedItself } from "@/lib/hotel/ota-counts";
import { jsonError, requireAuth } from "@/lib/api";
import { nextSeq } from "@/lib/counter";
import {
  BLOCK_BUSY, BOOKING_SOURCES, HotelError, ID_TYPES, foreignSchema, PAY_METHODS, clashMessage, cleanPhone, computeBill, dateKey, findClash, lockRoom,
  money, nightsBetween, parseDateKey, today,
} from "@/lib/hotel";
import { MEAL_LABEL, MEAL_PLANS, planRate } from "@/lib/hotel/meal-plans";
import { TAX_SELECT, readTax, splitTariff } from "@/lib/hotel/tax";
import { decodeIdPhotos, idPhotosSchema } from "@/lib/hotel/guest-cards";
import { deleteIdPhotoBlobs, storeIdPhotos } from "@/lib/hotel/id-photo-store";
import { STAFF_ID_PHOTOS } from "@/lib/hotel/id-photos";

// Booking list — view: arrivals (aane wale) / inhouse (ruke hue) / past / cancelled
export async function GET(request: Request) {
  try {
    const auth = await requireAuth("frontdesk");
    if (auth.error) return auth.error;
    const { ctx } = auth;

    const url = new URL(request.url);
    const view = url.searchParams.get("view") || "arrivals";
    const q = (url.searchParams.get("q") || "").trim().slice(0, 50);
    // Date filter — in dino mein jo stay chal raha ho (checkIn..checkOut)
    const range = readRange(url);

    const statusFor: Record<string, Prisma.BookingWhereInput> = {
      arrivals: { status: "RESERVED" },
      inhouse: { status: "CHECKED_IN" },
      past: { status: "CHECKED_OUT" },
      cancelled: { status: { in: ["CANCELLED", "NO_SHOW"] } },
    };
    const where: Prisma.BookingWhereInput = {
      outletId: ctx.outletId,
      ...(statusFor[view] ?? statusFor.arrivals),
      ...(q
        ? {
            OR: [
              { bookingNumber: { contains: q, mode: "insensitive" } },
              { guest: { name: { contains: q, mode: "insensitive" } } },
              { guest: { phone: { contains: q } } },
              { room: { number: { equals: q, mode: "insensitive" } } },
            ],
          }
        : {}),
      ...(range?.toDate ? { checkIn: { lte: range.toDate } } : {}),
      ...(range?.fromDate ? { checkOut: { gte: range.fromDate } } : {}),
    };
    const upcoming = view === "arrivals" || view === "inhouse";

    const [rows, hotel] = await Promise.all([
      db.booking.findMany({
        where,
        // Din ke group ke hisaab se: aane wale checkIn se, checked out checkOut se (naya pehle)
        orderBy: upcoming ? [{ checkIn: "asc" }, { createdAt: "asc" }] : view === "past" ? [{ checkOut: "desc" }, { updatedAt: "desc" }] : [{ checkIn: "desc" }],
        take: 200,
        include: {
          guest: { select: { name: true, phone: true } },
          room: { select: { number: true } },
          roomType: { select: { name: true } },
          charges: { select: { amount: true, gstPercent: true } },
          payments: { select: { amount: true } },
        },
      }),
      db.restaurant.findUnique({ where: { id: ctx.restaurantId }, select: TAX_SELECT }),
    ]);

    const tax = readTax(hotel);
    const data = rows.map((b) => {
      const bill = computeBill(b, tax);
      return {
        id: b.id,
        bookingNumber: b.bookingNumber,
        status: b.status,
        source: b.source,
        guestName: b.guest.name,
        guestPhone: b.guest.phone,
        roomNumber: b.room.number,
        roomType: b.roomType.name,
        checkIn: dateKey(b.checkIn),
        checkOut: dateKey(b.checkOut),
        nights: bill.nights,
        adults: b.adults,
        children: b.children,
        // Check-out ho gaya toh final bill, warna abhi tak ka andaaza
        total: b.total != null ? Number(b.total) : bill.total,
        paid: bill.paid,
        due: money((b.total != null ? Number(b.total) : bill.total) - bill.paid),
      };
    });

    return NextResponse.json({ success: true, data: { bookings: data, today: dateKey(today()) } });
  } catch (error) {
    console.error("List bookings error:", error);
    return jsonError("Something went wrong", 500);
  }
}

const guestSchema = z.object({
  name: z.string().trim().min(2, "Please enter the guest's name").max(80),
  phone: z.string().max(20),
  email: z.string().trim().email("Please enter a valid email").max(200).optional().or(z.literal("")),
  address: z.string().trim().max(300).optional(),
  idType: z.enum(ID_TYPES).optional().or(z.literal("")),
  idNumber: z.string().trim().max(40).optional(),
  foreignInfo: foreignSchema,
});

// GSTIN — 15 akshar (2 ank state + PAN + 1 + Z + 1)
const gstin = z.string().trim().toUpperCase().regex(/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/, "Please enter a valid 15-character GSTIN").optional().or(z.literal(""));

const createSchema = z.object({
  // Advanced billing — ek raat ka gross tariff (GST ke saath) aur usme room wala hissa; baaki meal plan mein
  grossTariff: z.coerce.number().min(0).max(500000).optional(),
  roomPart: z.coerce.number().min(0).max(500000).optional(),
  // B2B bill — company ka naam (trade name), GSTIN, pata
  billToName: z.string().trim().max(120).optional(),
  billToGstin: gstin,
  billToAddress: z.string().trim().max(300).optional(),
  roomId: z.string().min(1, "Please choose a room"),
  checkIn: z.string(),
  checkOut: z.string(),
  adults: z.coerce.number().int().min(1, "At least 1 adult").max(20),
  children: z.coerce.number().int().min(0).max(20).default(0),
  extraBeds: z.coerce.number().int().min(0).max(5).default(0),
  // Meal plan — EP / CP / MAP / AP (rate room type se)
  mealPlan: z.enum(MEAL_PLANS).default("EP"),
  // Khaali = room type ka rate
  ratePerNight: z.coerce.number().min(0).max(500000).optional(),
  source: z.enum(BOOKING_SOURCES).default("WALK_IN"),
  notes: z.string().trim().max(500).optional(),
  // true = guest abhi saamne hai — seedha check-in
  walkIn: z.boolean().default(false),
  guest: guestSchema,
  // Front desk ne li guest ki ID photo (aage + peeche) — optional
  idPhotos: idPhotosSchema.max(STAFF_ID_PHOTOS, `You can add up to ${STAFF_ID_PHOTOS} ID photos`).default([]),
  advance: z
    .object({ amount: z.coerce.number().min(0).max(5000000), method: z.enum(PAY_METHODS) })
    .optional(),
  // Airbnb / Booking.com ki booking (iCal) ka guest aaya — wahi room, woh OTA booking is booking se jud jaati hai
  fromBlockId: z.string().max(60).optional(),
});

// Nayi booking (aage ki) ya walk-in (abhi check-in)
export async function POST(request: Request) {
  try {
    const auth = await requireAuth("frontdesk");
    if (auth.error) return auth.error;
    const { ctx } = auth;

    const parsed = createSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError(parsed.error.issues[0]?.message || "Invalid details", 400);
    const d = parsed.data;

    const phone = cleanPhone(d.guest.phone);
    if (!phone) return jsonError("Please enter a valid 10-digit mobile number", 400);

    const checkIn = parseDateKey(d.checkIn);
    const checkOut = parseDateKey(d.checkOut);
    if (!checkIn || !checkOut) return jsonError("Please choose check-in and check-out dates", 400);
    if (checkOut <= checkIn) return jsonError("Check-out must be after check-in", 400);
    if (nightsBetween(checkIn, checkOut) > 90) return jsonError("A booking can be for at most 90 nights", 400);

    const now = today();
    if (d.walkIn && checkIn.getTime() !== now.getTime()) return jsonError("Walk-in check-in must start today", 400);
    if (checkIn < now) return jsonError("Check-in date cannot be in the past", 400);
    // Check-in pe ID zaroori (hotel register / police verification)
    if (d.walkIn && (!d.guest.idType || !d.guest.idNumber)) {
      return jsonError("Please enter the guest's ID proof to check in", 400);
    }
    // Sab photos main guest ki (0)
    const decoded = decodeIdPhotos(d.idPhotos.map((p) => ({ data: p.data, guest: 0 })));
    if ("error" in decoded) return jsonError(decoded.error!, 400);

    const tax = readTax(await db.restaurant.findUnique({ where: { id: ctx.restaurantId }, select: TAX_SELECT }));
    // Gross tariff ka bantwara — room wala hissa limit se upar nahi
    const cap = tax.roomTariffCap ?? Infinity;
    const split = tax.advanced && d.grossTariff ? splitTariff(d.grossTariff, Math.min(d.roomPart ?? d.grossTariff, cap), tax) : null;

    // ID photo Blob mein taale ke saath (database mein sirf pata) — booking na bane (room bhar gaya) toh Blob wali bhi hatao
    const stored = await storeIdPhotos(decoded.docs);
    const booking = await db
      .$transaction(async (tx) => {
        await lockRoom(tx, d.roomId);

        const room = await tx.room.findFirst({
          where: { id: d.roomId, outletId: ctx.outletId, isActive: true },
          include: { roomType: true },
        });
        if (!room) throw new HotelError("Room not found", 404);
        if (d.walkIn && room.status !== "AVAILABLE") {
          throw new HotelError(
            room.status === "CLEANING"
              ? `Room ${room.number} is not cleaned yet. Mark it ready in Housekeeping first.`
              : `Room ${room.number} is ${room.status.toLowerCase()} right now`
          );
        }

        // OTA booking se — wahi room ki, aur abhi tak kisi chalti booking se judi na ho
        const block = d.fromBlockId
          ? await tx.externalBlock.findFirst({ where: { id: d.fromBlockId, roomId: room.id, ...BLOCK_BUSY }, select: { id: true, importId: true } })
          : null;
        if (d.fromBlockId && !block) throw new HotelError("This booking from the other site is already checked in, or was removed in the last sync", 409);
        const site = block ? (await tx.roomCalendarImport.findUnique({ where: { id: block.importId }, select: { name: true } }))?.name ?? "Other site" : null;

        // Meal plan ka rate — room type pe woh plan na ho toh mana
        const typeMealRate = planRate(room.roomType, d.mealPlan);
        if (typeMealRate == null) throw new HotelError(`${room.roomType.name} does not offer ${MEAL_LABEL[d.mealPlan]}`);
        // Gross tariff diya ho toh meal plan ka paisa usi ke "plan" wale hisse mein hai
        const mealRate = split ? 0 : typeMealRate;

        const clash = await findClash(tx, room.id, checkIn, checkOut, undefined, block?.id);
        if (clash) throw new HotelError(clashMessage(clash), 409);

        // Purana guest (same phone) — details naye se update
        const g = d.guest;
        const guestData = {
          name: g.name,
          email: g.email || undefined,
          address: g.address || undefined,
          idType: g.idType || undefined,
          idNumber: g.idNumber || undefined,
          // null = Indian (purana videshi data hatao), undefined = mat chhuo
          foreignInfo: g.foreignInfo === undefined ? undefined : g.foreignInfo === null ? Prisma.DbNull : g.foreignInfo,
        };
        const guest = await tx.guest.upsert({
          where: { restaurantId_phone: { restaurantId: ctx.restaurantId, phone } },
          create: { restaurantId: ctx.restaurantId, phone, ...guestData },
          update: guestData,
        });

        // Rate calendar — har raat ka rate (normal / weekend / tyohar). Staff ne apna rate likha toh woh har raat (flat)
        const calendar = await nightlyRates(tx, room.roomTypeId, checkIn, checkOut);
        const typeRate = calendar.length ? sumRates(calendar) / calendar.length : Number(room.roomType.baseRate);
        const flat = split != null || d.ratePerNight !== undefined;
        const wantedRate = split ? split.ratePerNight : flat ? d.ratePerNight! : typeRate;
        // Calendar se kam rate — ijazat na ho toh calendar ka rate lagao aur kam rate manzoori ke liye bhejo
        const rateOk = !flat || (split ? split.ratePerNight + split.planPerNight : wantedRate) >= typeRate || (await canGiveDiscount(ctx, tx));
        if (split && !rateOk) throw new HotelError(`This tariff is lower than the room rate (${Math.round(typeRate)} a night before GST). Ask the owner or manager to make this booking.`, 403);
        const useCalendar = !flat || !rateOk;

        const seq = await nextSeq(tx, `booking:${ctx.outletId}`);
        const created = await tx.booking.create({
          data: {
            restaurantId: ctx.restaurantId,
            outletId: ctx.outletId,
            bookingNumber: `BK-${String(seq).padStart(4, "0")}`,
            guestId: guest.id,
            roomId: room.id,
            roomTypeId: room.roomTypeId,
            status: d.walkIn ? "CHECKED_IN" : "RESERVED",
            source: block ? "ONLINE" : d.walkIn ? "WALK_IN" : d.source,
            checkIn,
            checkOut,
            adults: d.adults,
            children: d.children,
            extraBeds: d.extraBeds,
            mealPlan: d.mealPlan,
            mealRate,
            planPerNight: split?.planPerNight ?? 0,
            planTaxPercent: split?.planTaxPercent ?? 0,
            billToName: tax.advanced ? d.billToName || null : null,
            billToGstin: tax.advanced ? d.billToGstin || null : null,
            billToAddress: tax.advanced ? d.billToAddress || null : null,
            ratePerNight: useCalendar ? (calendar[0]?.rate ?? typeRate) : wantedRate,
            nightRates: useCalendar && calendar.length ? toStored(calendar) : undefined,
            extraBedRate: room.roomType.extraBedRate,
            checkedInAt: d.walkIn ? new Date() : null,
            notes: (site ? [`${site} booking`, d.notes].filter(Boolean).join(" · ") : d.notes) || null,
            createdById: ctx.userId,
            ...(stored.length ? { idDocuments: { create: stored } } : {}),
          },
        });
        // OTA booking ab is booking se judi — room ab yahi booking rokti hai
        if (block) await tx.externalBlock.update({ where: { id: block.id }, data: { bookingId: created.id } });
        // Booking.com / MMT ne khud becha — wahan ki ginti site ne khud ghata di (staff ko dobara na kahein)
        else await siteChangedItself(tx, ctx.outletId, created.source, created.roomTypeId, checkIn, checkOut, -1);

        if (d.advance && d.advance.amount > 0) {
          await tx.bookingPayment.create({
            data: { bookingId: created.id, amount: d.advance.amount, method: d.advance.method, note: "Advance", createdById: ctx.userId },
          });
        }

        if (d.walkIn) {
          await tx.room.update({ where: { id: room.id }, data: { status: "OCCUPIED", statusUpdatedAt: new Date() } });
        }
        if (!rateOk) await askDiscount(tx, ctx, created.id, "RATE", wantedRate, typeRate);
        return { ...created, discountPending: !rateOk };
      })
      .catch(async (err) => {
        await deleteIdPhotoBlobs(stored.map((x) => x.blobUrl));
        throw err;
      });

    // Aage ki booking — guest ko WhatsApp pe confirm (walk-in ko nahi, woh saamne hai)
    if (!d.walkIn) queueBookingWhatsApp(booking.id, "BOOKING_CONFIRM");
    // Room bhara — OTA par ginti (haath wali) dobara
    otaCountsChanged(ctx.outletId);
    return NextResponse.json({ success: true, data: { id: booking.id, bookingNumber: booking.bookingNumber, discountPending: booking.discountPending } });
  } catch (error) {
    if (error instanceof HotelError) return jsonError(error.message, error.status);
    console.error("Create booking error:", error);
    return jsonError("Something went wrong", 500);
  }
}
