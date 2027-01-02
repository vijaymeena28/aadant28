import { NextResponse } from "next/server";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { jsonError, requireAuth } from "@/lib/api";
import { nextSeq } from "@/lib/counter";
import { askDiscount, canGiveDiscount } from "@/lib/hotel/discount";
import { getPaySettings, payOptions } from "@/lib/hotel/pay";
import { nightlyRates, toStored } from "@/lib/hotel/rates";
import { queueBookingWhatsApp } from "@/lib/hotel/wa-messages";
import { otaCountsChanged, siteChangedItself } from "@/lib/hotel/ota-counts";
import { readOtherGuests } from "@/lib/hotel/other-guests";
import { TAX_SELECT, grossPerNight, readTax, splitTariff } from "@/lib/hotel/tax";
import {
  HotelError, ID_TYPES, PAY_METHODS, foreignSchema, breakupOf, clashMessage, computeBill, finalBill, dateKey, findClash, lockRoom, nightsBetween,
  parseDateKey, today,
} from "@/lib/hotel";

type Params = { params: Promise<{ id: string }> };

async function loadBooking(id: string, outletId: string) {
  return db.booking.findFirst({
    where: { id, outletId },
    include: {
      guest: true,
      room: { select: { id: true, number: true, floor: true, status: true } },
      roomType: { select: { id: true, name: true, maxAdults: true, maxChildren: true } },
      charges: { orderBy: { createdAt: "asc" } },
      payments: { orderBy: { createdAt: "asc" } },
      // Pre check-in mein guest ki bheji ID photos (sirf id — photo alag route se)
      idDocuments: { select: { id: true, guestIndex: true }, orderBy: { createdAt: "asc" } },
    },
  });
}

// Booking ki poori jaankari + bill (check-out se pehle = abhi tak ka andaaza)
export async function GET(_request: Request, { params }: Params) {
  try {
    const auth = await requireAuth("frontdesk");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const { id } = await params;

    const [b, settings, qr] = await Promise.all([
      loadBooking(id, ctx.outletId),
      db.restaurant.findUnique({ where: { id: ctx.restaurantId }, select: TAX_SELECT }),
      // QR se aayi booking — guest ka ID photo wahan hai
      db.bookingRequest.findUnique({ where: { bookingId: id }, select: { id: true, idDocuments: { select: { id: true, guestIndex: true }, orderBy: { createdAt: "asc" } } } }),
    ]);
    const pay = await getPaySettings(ctx.restaurantId);
    if (!b) return jsonError("Booking not found", 404);

    const tax = readTax(settings);
    const bill = finalBill(computeBill(b, tax), b);
    return NextResponse.json({
      success: true,
      data: {
        id: b.id,
        bookingNumber: b.bookingNumber,
        billNumber: b.billNumber,
        status: b.status,
        source: b.source,
        checkIn: dateKey(b.checkIn),
        checkOut: dateKey(b.checkOut),
        checkedInAt: b.checkedInAt,
        checkedOutAt: b.checkedOutAt,
        adults: b.adults,
        children: b.children,
        extraBeds: b.extraBeds,
        ratePerNight: Number(b.ratePerNight),
        mealPlan: b.mealPlan,
        mealRate: Number(b.mealRate),
        // Advanced billing — tariff ka meal plan wala hissa, ek raat ka gross (GST ke saath), B2B, judi hui rooms
        planPerNight: Number(b.planPerNight),
        planTaxPercent: Number(b.planTaxPercent),
        gross: grossPerNight(Number(b.ratePerNight), Number(b.planPerNight), Number(b.planTaxPercent), tax),
        billTo: { name: b.billToName ?? "", gstin: b.billToGstin ?? "", address: b.billToAddress ?? "" },
        groupId: b.groupId,
        // Pre check-in — guest ne link se details bhari
        preCheckinAt: b.preCheckinAt,
        arrivalTime: b.arrivalTime,
        checkinPhotos: b.idDocuments.map((x) => ({ id: x.id, guest: x.guestIndex })),
        extraBedRate: Number(b.extraBedRate),
        discount: Number(b.discount),
        notes: b.notes,
        cancelReason: b.cancelReason,
        guest: {
          id: b.guest.id,
          name: b.guest.name,
          phone: b.guest.phone,
          email: b.guest.email,
          address: b.guest.address,
          idType: b.guest.idType,
          idNumber: b.guest.idNumber,
          foreignInfo: b.guest.foreignInfo,
        },
        room: b.room,
        roomType: b.roomType,
        charges: b.charges.map((c) => ({ id: c.id, description: c.description, amount: Number(c.amount), sacCode: c.sacCode, gstPercent: c.gstPercent == null ? null : Number(c.gstPercent), createdAt: c.createdAt })),
        payments: b.payments.map((p) => ({ id: p.id, amount: Number(p.amount), method: p.method, note: p.note, createdAt: p.createdAt })),
        bill,
        // Check-out popup ka andaaza isi se (server jaisa hisaab)
        tax,
        otherGuests: readOtherGuests(b.otherGuests),
        qrRequest: qr ? { id: qr.id, idPhotos: qr.idDocuments.map((x) => ({ id: x.id, guest: x.guestIndex })) } : null,
        // Check-out pe guest ko dikhane ke liye UPI QR
        upi: pay && payOptions(pay).upi ? { upiId: pay.upiId!, payeeName: pay.upiPayeeName || "" } : null,
        today: dateKey(today()),
        canDeletePayments: ctx.role === "OWNER" || ctx.role === "MANAGER",
      },
    });
  } catch (error) {
    console.error("Get booking error:", error);
    return jsonError("Something went wrong", 500);
  }
}

const guestPatch = z
  .object({
    name: z.string().trim().min(2).max(80).optional(),
    email: z.string().trim().email().max(200).optional().or(z.literal("")),
    address: z.string().trim().max(300).optional(),
    idType: z.enum(ID_TYPES).optional().or(z.literal("")),
    idNumber: z.string().trim().max(40).optional(),
    foreignInfo: foreignSchema,
  })
  .optional();

const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("checkin"), guest: guestPatch }),
  z.object({
    action: z.literal("checkout"),
    // Asli check-out date (khaali = aaj)
    checkOut: z.string().optional(),
    discount: z.coerce.number().min(0).max(5000000).optional(),
    payment: z.object({ amount: z.coerce.number().min(0).max(5000000), method: z.enum(PAY_METHODS) }).optional(),
    // Baaki paisa baad mein (company / credit) — jaan-boojh ke
    allowDue: z.boolean().default(false),
  }),
  z.object({ action: z.literal("cancel"), reason: z.string().trim().max(200).optional() }),
  z.object({ action: z.literal("noshow") }),
  z.object({
    action: z.literal("update"),
    roomId: z.string().min(1).optional(),
    checkIn: z.string().optional(),
    checkOut: z.string().optional(),
    adults: z.coerce.number().int().min(1).max(20).optional(),
    children: z.coerce.number().int().min(0).max(20).optional(),
    extraBeds: z.coerce.number().int().min(0).max(5).optional(),
    ratePerNight: z.coerce.number().min(0).max(500000).optional(),
    discount: z.coerce.number().min(0).max(5000000).optional(),
    notes: z.string().trim().max(500).optional(),
    guest: guestPatch,
    // Advanced billing — gross tariff (GST ke saath) + room wala hissa; B2B naam / GSTIN / pata
    grossTariff: z.coerce.number().min(0).max(500000).optional(),
    roomPart: z.coerce.number().min(0).max(500000).optional(),
    billToName: z.string().trim().max(120).optional(),
    billToGstin: z.string().trim().toUpperCase().regex(/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/, "Please enter a valid 15-character GSTIN").optional().or(z.literal("")),
    billToAddress: z.string().trim().max(300).optional(),
  }),
]);

function guestData(g: z.infer<typeof guestPatch>) {
  if (!g) return null;
  return {
    name: g.name || undefined,
    email: g.email === undefined ? undefined : g.email || null,
    address: g.address === undefined ? undefined : g.address || null,
    idType: g.idType === undefined ? undefined : g.idType || null,
    idNumber: g.idNumber === undefined ? undefined : g.idNumber || null,
    foreignInfo: g.foreignInfo === undefined ? undefined : g.foreignInfo === null ? Prisma.DbNull : g.foreignInfo,
  };
}

export async function PATCH(request: Request, { params }: Params) {
  try {
    const auth = await requireAuth("frontdesk");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const { id } = await params;

    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError(parsed.error.issues[0]?.message || "Invalid details", 400);
    const body = parsed.data;

    const first = await db.booking.findFirst({ where: { id, outletId: ctx.outletId }, select: { id: true, roomId: true } });
    if (!first) return jsonError("Booking not found", 404);

    const tax = readTax(await db.restaurant.findUnique({ where: { id: ctx.restaurantId }, select: TAX_SELECT }));
    const now = today();
    const canDiscount = await canGiveDiscount(ctx);

    // Check-out pe naya / bada discount — ijazat nahi toh manzoori ke liye bhejo, check-out abhi nahi
    if (body.action === "checkout" && body.discount !== undefined && !canDiscount) {
      const cur = await db.booking.findUnique({ where: { id }, select: { discount: true } });
      if (body.discount > Number(cur?.discount ?? 0)) {
        await db.$transaction((tx) => askDiscount(tx, ctx, id, "DISCOUNT", body.discount!));
        return jsonError(`Discount of ₹${body.discount} is sent to the owner for approval. Check out after it is approved, or withdraw it and check out without it.`, 409);
      }
    }

    const result = await db.$transaction(async (tx) => {
      // Room change ho toh dono room lock — hamesha same order mein (deadlock na ho)
      const newRoomId = body.action === "update" ? body.roomId : undefined;
      const lockIds = Array.from(new Set([first.roomId, newRoomId].filter(Boolean) as string[])).sort();
      for (const rid of lockIds) await lockRoom(tx, rid);

      const b = await tx.booking.findFirst({
        where: { id, outletId: ctx.outletId },
        include: { guest: true, room: true, charges: true, payments: true },
      });
      if (!b) throw new HotelError("Booking not found", 404);

      switch (body.action) {
        case "checkin": {
          if (b.status !== "RESERVED") throw new HotelError("Only a reserved booking can be checked in");
          if (b.checkIn > now) throw new HotelError(`This booking starts on ${dateKey(b.checkIn)}. Change the dates to check in early.`);
          if (b.room.status !== "AVAILABLE") {
            throw new HotelError(
              b.room.status === "CLEANING"
                ? `Room ${b.room.number} is not cleaned yet. Mark it ready in Housekeeping first.`
                : b.room.status === "OCCUPIED"
                  ? `Room ${b.room.number} still has a guest. Check them out or move this booking to another room.`
                  : `Room ${b.room.number} is under maintenance. Move this booking to another room.`
            );
          }
          const g = guestData(body.guest);
          const idType = g?.idType !== undefined ? g.idType : b.guest.idType;
          const idNumber = g?.idNumber !== undefined ? g.idNumber : b.guest.idNumber;
          if (!idType || !idNumber) throw new HotelError("Please enter the guest's ID proof to check in");
          if (g) await tx.guest.update({ where: { id: b.guestId }, data: g });

          // Der se aaye — raatein aaj se ginein (beech ki raatein khaali gayi)
          const checkIn = b.checkIn < now ? now : b.checkIn;
          const checkOut = b.checkOut <= checkIn ? new Date(checkIn.getTime() + 86_400_000) : b.checkOut;
          if (checkOut.getTime() !== b.checkOut.getTime()) {
            const clash = await findClash(tx, b.roomId, checkIn, checkOut, b.id);
            if (clash) throw new HotelError(clashMessage(clash), 409);
          }
          await tx.booking.update({
            where: { id: b.id },
            data: { status: "CHECKED_IN", checkedInAt: new Date(), checkIn, checkOut },
          });
          await tx.room.update({ where: { id: b.roomId }, data: { status: "OCCUPIED", statusUpdatedAt: new Date() } });
          return { message: `Checked in to room ${b.room.number}` };
        }

        case "checkout": {
          if (b.status !== "CHECKED_IN") throw new HotelError("Only a checked-in guest can be checked out");
          // Manzoori baaki — pehle approve / reject / withdraw
          const waiting = await tx.discountRequest.count({ where: { bookingId: b.id, status: "PENDING" } });
          if (waiting) throw new HotelError("A discount is waiting for approval. Approve, reject or withdraw it first.", 409);
          const checkOut = body.checkOut ? parseDateKey(body.checkOut) : now;
          if (!checkOut) throw new HotelError("Please choose a valid check-out date");
          if (checkOut < b.checkIn) throw new HotelError("Check-out cannot be before check-in");
          if (checkOut > now) throw new HotelError("Check-out date cannot be in the future");
          // Same din aana-jaana = 1 raat; DB mein checkOut > checkIn rakho (agla guest usi din aa sake)
          const storedCheckOut = checkOut.getTime() === b.checkIn.getTime() ? new Date(b.checkIn.getTime() + 86_400_000) : checkOut;
          if (storedCheckOut > b.checkOut) {
            const clash = await findClash(tx, b.roomId, b.checkIn, storedCheckOut, b.id);
            if (clash) throw new HotelError(`Stay overlaps the next booking: ${clashMessage(clash)}`, 409);
          }

          // Calendar wali booking — zyada ruka toh sirf nayi raaton ka rate; pehle ki raatein booking ke waqt wale rate pe (lock)
          let nightRates = b.nightRates;
          if (Array.isArray(b.nightRates) && storedCheckOut > b.checkOut) {
            const kept = (b.nightRates as { date: string; rate: number }[]).filter((x) => x.date < dateKey(b.checkOut));
            // Purani raatein poori mili toh unhe rakho; warna (purana data) pehle jaisa poora dobara
            nightRates =
              kept.length === nightsBetween(b.checkIn, b.checkOut)
                ? [...kept, ...toStored(await nightlyRates(tx, b.roomTypeId, b.checkOut, storedCheckOut, { excludeBookingId: b.id }))]
                : toStored(await nightlyRates(tx, b.roomTypeId, b.checkIn, storedCheckOut, { excludeBookingId: b.id }));
            await tx.booking.update({ where: { id: b.id }, data: { nightRates } });
          }

          const payments = [...b.payments];
          if (body.payment && body.payment.amount > 0) {
            const p = await tx.bookingPayment.create({
              data: { bookingId: b.id, amount: body.payment.amount, method: body.payment.method, note: "At check-out", createdById: ctx.userId },
            });
            payments.push(p);
          }
          const discount = body.discount ?? b.discount;
          const bill = computeBill({ ...b, nightRates, discount, payments }, tax, storedCheckOut);
          if (bill.due > 0.5 && !body.allowDue) {
            throw new HotelError(`₹${bill.due.toFixed(2)} is still due. Collect the payment or mark it as pending.`);
          }

          const seq = await nextSeq(tx, `hotelbill:${ctx.outletId}`);
          const billNumber = `HB-${String(seq).padStart(4, "0")}`;
          await tx.booking.update({
            where: { id: b.id },
            data: {
              status: "CHECKED_OUT",
              checkedOutAt: new Date(),
              checkOut: storedCheckOut,
              billNumber,
              roomCharges: bill.roomCharges,
              extraCharges: bill.extraCharges,
              discount: bill.discount,
              taxPercent: bill.taxPercent,
              taxAmount: bill.taxAmount,
              taxBreakup: { ...breakupOf(bill) },
              total: bill.total,
            },
          });
          // Safai ke liye housekeeping ko
          await tx.room.update({ where: { id: b.roomId }, data: { status: "CLEANING", statusUpdatedAt: new Date() } });
          return { message: `Checked out. Bill ${billNumber}`, billNumber };
        }

        case "cancel": {
          if (b.status !== "RESERVED") throw new HotelError("Only a reserved booking can be cancelled");
          await tx.booking.update({
            where: { id: b.id },
            data: { status: "CANCELLED", cancelledAt: new Date(), cancelReason: body.reason || null },
          });
          // Booking.com / MMT ki booking cancel — site room khud wapas khol deti hai
          await siteChangedItself(tx, ctx.outletId, b.source, b.roomTypeId, b.checkIn, b.checkOut, 1);
          return { message: "Booking cancelled" };
        }

        case "noshow": {
          if (b.status !== "RESERVED") throw new HotelError("Only a reserved booking can be marked no-show");
          if (b.checkIn > now) throw new HotelError("The check-in date has not come yet");
          await tx.booking.update({ where: { id: b.id }, data: { status: "NO_SHOW", cancelledAt: new Date() } });
          return { message: "Marked as no-show" };
        }

        case "update": {
          if (b.status !== "RESERVED" && b.status !== "CHECKED_IN") throw new HotelError("This booking can no longer be changed");
          const inHouse = b.status === "CHECKED_IN";

          let checkIn = b.checkIn;
          if (body.checkIn) {
            if (inHouse) throw new HotelError("Check-in date cannot change after the guest has checked in");
            const d = parseDateKey(body.checkIn);
            if (!d) throw new HotelError("Please choose a valid check-in date");
            if (d < now) throw new HotelError("Check-in date cannot be in the past");
            checkIn = d;
          }
          let checkOut = b.checkOut;
          if (body.checkOut) {
            const d = parseDateKey(body.checkOut);
            if (!d) throw new HotelError("Please choose a valid check-out date");
            checkOut = d;
          }
          if (checkOut <= checkIn) throw new HotelError("Check-out must be after check-in");
          if (nightsBetween(checkIn, checkOut) > 90) throw new HotelError("A booking can be for at most 90 nights");

          let roomId = b.roomId;
          let roomTypeId = b.roomTypeId;
          if (newRoomId && newRoomId !== b.roomId) {
            const room = await tx.room.findFirst({ where: { id: newRoomId, outletId: ctx.outletId, isActive: true } });
            if (!room) throw new HotelError("Room not found", 404);
            if (inHouse && room.status !== "AVAILABLE") throw new HotelError(`Room ${room.number} is not ready`);
            roomId = room.id;
            roomTypeId = room.roomTypeId;
          }

          const datesOrRoomChanged =
            roomId !== b.roomId || checkIn.getTime() !== b.checkIn.getTime() || checkOut.getTime() !== b.checkOut.getTime();
          if (datesOrRoomChanged) {
            const clash = await findClash(tx, roomId, checkIn, checkOut, b.id);
            if (clash) throw new HotelError(clashMessage(clash), 409);
          }

          const g = guestData(body.guest);
          if (g) await tx.guest.update({ where: { id: b.guestId }, data: g });

          // Kam rate / zyada discount — ijazat nahi toh manzoori ke liye (baaki badlav abhi lag jaate hain)
          let ratePerNight = body.ratePerNight;
          let discount = body.discount;
          const asked: string[] = [];
          // Gross tariff badla — room + plan dobara baanto (room wala hissa limit se upar nahi)
          let plan: { planPerNight: number; planTaxPercent: number; mealRate?: number } | undefined;
          if (tax.advanced && body.grossTariff) {
            const sp = splitTariff(body.grossTariff, Math.min(body.roomPart ?? body.grossTariff, tax.roomTariffCap ?? Infinity), tax);
            const same = sp.ratePerNight === Number(b.ratePerNight) && sp.planPerNight === Number(b.planPerNight);
            if (!same) {
              if (!canDiscount && sp.ratePerNight + sp.planPerNight < Number(b.ratePerNight) + Number(b.planPerNight)) {
                throw new HotelError("This tariff is lower than the one on the booking. Ask the owner or manager to change it.", 403);
              }
              ratePerNight = sp.ratePerNight;
              plan = { planPerNight: sp.planPerNight, planTaxPercent: sp.planTaxPercent, ...(sp.planPerNight > 0 ? { mealRate: 0 } : {}) };
            } else ratePerNight = undefined;
          }
          if (!canDiscount && !plan && ratePerNight !== undefined && ratePerNight < Number(b.ratePerNight)) {
            await askDiscount(tx, ctx, b.id, "RATE", ratePerNight, Number(b.ratePerNight));
            asked.push(`rate ₹${ratePerNight}`);
            ratePerNight = undefined;
          }
          if (!canDiscount && discount !== undefined && discount > Number(b.discount)) {
            await askDiscount(tx, ctx, b.id, "DISCOUNT", discount);
            asked.push(`discount ₹${discount}`);
            discount = undefined;
          }

          // Rate: staff ne likha = har raat wahi (flat); warna calendar booking ke naye dates / room ke hisaab se
          let nightRates: Prisma.InputJsonValue | typeof Prisma.DbNull | undefined;
          if (plan || (ratePerNight !== undefined && ratePerNight !== Number(b.ratePerNight))) nightRates = Prisma.DbNull;
          else if (Array.isArray(b.nightRates) && datesOrRoomChanged) {
            const cal = await nightlyRates(tx, roomTypeId, checkIn, checkOut, { excludeBookingId: b.id });
            nightRates = toStored(cal);
            ratePerNight = cal[0]?.rate ?? ratePerNight;
          }

          await tx.booking.update({
            where: { id: b.id },
            data: {
              nightRates,
              roomId,
              roomTypeId,
              checkIn,
              checkOut,
              adults: body.adults,
              children: body.children,
              extraBeds: body.extraBeds,
              ratePerNight,
              ...plan,
              ...(tax.advanced
                ? {
                    billToName: body.billToName === undefined ? undefined : body.billToName || null,
                    billToGstin: body.billToGstin === undefined ? undefined : body.billToGstin || null,
                    billToAddress: body.billToAddress === undefined ? undefined : body.billToAddress || null,
                  }
                : {}),
              discount,
              notes: body.notes === undefined ? undefined : body.notes || null,
            },
          });

          // Ruka hua guest doosre room mein — purana safai ko, naya occupied
          if (inHouse && roomId !== b.roomId) {
            await tx.room.update({ where: { id: b.roomId }, data: { status: "CLEANING", statusUpdatedAt: new Date() } });
            await tx.room.update({ where: { id: roomId }, data: { status: "OCCUPIED", statusUpdatedAt: new Date() } });
          }
          return { message: asked.length ? `Booking updated. ${asked.join(" and ")} sent to the owner for approval.` : "Booking updated" };
        }
      }
    });

    await db.auditLog.create({
      data: {
        userId: ctx.userId,
        restaurantId: ctx.restaurantId,
        action: `BOOKING_${body.action.toUpperCase()}`,
        entity: "Booking",
        entityId: id,
      },
    });

    // Check-out ho gaya — guest ko bill ka link WhatsApp pe (review baad mein cron se)
    if (body.action === "checkout") queueBookingWhatsApp(id, "CHECKOUT_BILL");
    // Room bhara / khaali hua — OTA par ginti (haath wali) dobara
    otaCountsChanged(ctx.outletId);
    return NextResponse.json({ success: true, data: result });
  } catch (error) {
    if (error instanceof HotelError) return jsonError(error.message, error.status);
    console.error("Update booking error:", error);
    return jsonError("Something went wrong", 500);
  }
}
