import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { jsonError, requireAuth } from "@/lib/api";
import { nextSeq } from "@/lib/counter";
import { HotelError, clashMessage, dateKey, findClash, lockRoom, today } from "@/lib/hotel";
import { freeRooms } from "@/lib/hotel/requests";
import { askDiscount, canGiveDiscount } from "@/lib/hotel/discount";
import { nightlyRates, sumRates, toStored } from "@/lib/hotel/rates";
import { queueBookingWhatsApp } from "@/lib/hotel/wa-messages";
import { readOtherGuests } from "@/lib/hotel/other-guests";
import { MEAL_LABEL, isMealPlan, planRate } from "@/lib/hotel/meal-plans";
import { otaCountsChanged } from "@/lib/hotel/ota-counts";
import { refreshRoomCalendars } from "@/lib/hotel/ical";
import { hotelPreview } from "@/lib/hotel/preview";

type Params = { params: Promise<{ id: string }> };

function statusLink(request: Request, token: string) {
  const origin = (process.env.NEXT_PUBLIC_APP_URL || new URL(request.url).origin).replace(/\/$/, "");
  return `${origin}/hotel/s/${token}`;
}

// Request ki poori jaankari + un dates pe khaali rooms (accept karte waqt room dene ke liye)
export async function GET(request: Request, { params }: Params) {
  try {
    const auth = await requireAuth("frontdesk");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const { id } = await params;

    const r = await db.bookingRequest.findFirst({
      where: { id, outletId: ctx.outletId },
      include: { idDocuments: { select: { id: true, guestIndex: true }, orderBy: { createdAt: "asc" } } },
    });
    if (!r) return jsonError("Request not found", 404);

    const [types, free, booking] = await Promise.all([
      db.roomType.findMany({ where: { outletId: ctx.outletId, isActive: true }, select: { id: true, name: true, baseRate: true, maxAdults: true, maxChildren: true } }),
      r.status === "PENDING" ? freeRooms(ctx.outletId, r.checkIn, r.checkOut) : Promise.resolve([]),
      r.bookingId ? db.booking.findUnique({ where: { id: r.bookingId }, select: { bookingNumber: true, room: { select: { number: true } } } }) : null,
    ]);
    const chosen = r.roomId ? await db.room.findUnique({ where: { id: r.roomId }, select: { number: true } }) : null;

    return NextResponse.json({
      success: true,
      data: {
        id: r.id,
        status: r.status,
        guestName: r.guestName,
        guestPhone: r.guestPhone,
        qrLabel: r.qrLabel,
        guestEmail: r.guestEmail,
        guestAddress: r.guestAddress,
        idType: r.idType,
        idNumber: r.idNumber,
        otherGuests: readOtherGuests(r.otherGuests),
        mealPlan: r.mealPlan,
        idPhotos: r.idDocuments.map((x) => ({ id: x.id, guest: x.guestIndex })),
        notes: r.notes,
        roomTypeId: r.roomTypeId,
        roomType: types.find((t) => t.id === r.roomTypeId)?.name ?? "",
        chosenRoomId: r.roomId,
        chosenRoomNumber: chosen?.number ?? null,
        checkIn: dateKey(r.checkIn),
        checkOut: dateKey(r.checkOut),
        adults: r.adults,
        children: r.children,
        estimate: Number(r.estimate),
        rejectReason: r.rejectReason,
        advanceAmount: Number(r.advanceAmount),
        advanceStatus: r.advanceStatus,
        advanceMethod: r.advanceMethod,
        bookingId: r.bookingId,
        bookingNumber: booking?.bookingNumber ?? null,
        roomNumber: booking?.room.number ?? null,
        createdAt: r.createdAt,
        statusLink: statusLink(request, r.token),
        roomTypes: types.map((t) => ({ id: t.id, name: t.name, baseRate: Number(t.baseRate), maxAdults: t.maxAdults, maxChildren: t.maxChildren })),
        freeRooms: free,
      },
    });
  } catch (error) {
    console.error("Get booking request error:", error);
    return jsonError("Something went wrong", 500);
  }
}

const schema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("accept"),
    roomId: z.string().min(1, "Please choose a room"),
    // Khaali = room type ka rate
    ratePerNight: z.coerce.number().min(0).max(500000).optional(),
    advanceAmount: z.coerce.number().min(0).max(5000000).default(0),
  }),
  z.object({ action: z.literal("reject"), reason: z.string().trim().max(200).optional() }),
  // Customer ne UPI / cash diya — hotel ne paisa dekh liya
  z.object({ action: z.literal("advance-received"), method: z.enum(["UPI", "CASH"]).optional() }),
]);

export async function PATCH(request: Request, { params }: Params) {
  try {
    const auth = await requireAuth("frontdesk");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const { id } = await params;

    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError(parsed.error.issues[0]?.message || "Invalid details", 400);
    const body = parsed.data;

    const first = await db.bookingRequest.findFirst({ where: { id, outletId: ctx.outletId }, select: { id: true, status: true } });
    if (!first) return jsonError("Request not found", 404);

    // Accept se theek pehle is room ke OTA calendar (Booking.com / MMT...) taaza padho — neeche wala clash check
    // phir abhi ki bookings pe chalta hai, ghante bhar purani pe nahi. Link jawab na de toh Accept nahi rukta, bas bata dete hain.
    // Abhi sirf preview wale hotels mein (lib/hotel/preview.ts)
    const fresh = body.action === "accept" && first.status === "PENDING" && (await hotelPreview(ctx.restaurantId));
    const unchecked = fresh ? await refreshRoomCalendars(body.roomId, ctx.outletId) : [];

    const result = await db.$transaction(async (tx) => {
      if (body.action === "accept") await lockRoom(tx, body.roomId);
      const r = await tx.bookingRequest.findFirst({ where: { id, outletId: ctx.outletId } });
      if (!r) throw new HotelError("Request not found", 404);

      if (body.action === "reject") {
        if (r.status !== "PENDING") throw new HotelError("This request is already handled");
        await tx.bookingRequest.update({
          where: { id: r.id },
          data: { status: "REJECTED", rejectReason: body.reason || null, decidedById: ctx.userId, decidedAt: new Date() },
        });
        // Website par advance de chuka guest (room nahi ruka tha) — paisa hotel ke Razorpay mein hai, wapas karna hotel ka kaam
        const paid = r.advanceStatus === "PAID" && !!r.razorpayPaymentId;
        return { message: paid ? `Request rejected. Please refund ₹${Number(r.advanceAmount).toFixed(0)} to the guest from your Razorpay account.` : "Request rejected" };
      }

      if (body.action === "advance-received") {
        if (r.status !== "ACCEPTED" || !r.bookingId) throw new HotelError("Accept the request first");
        if (r.advanceStatus === "PAID") throw new HotelError("Advance is already marked as received");
        if (r.advanceStatus === "NONE") throw new HotelError("No advance was asked for this booking");
        const method = body.method ?? (r.advanceMethod === "UPI" ? "UPI" : "CASH");
        // Pehle "PAID" pakka karo (sirf agar abhi tak PAID nahi) — usi pal guest ka Razorpay payment bhi aa jaaye toh
        // advance do baar nahi judta (dono mein se ek hi jeetega)
        const { count } = await tx.bookingRequest.updateMany({
          where: { id: r.id, advanceStatus: { not: "PAID" } },
          data: { advanceStatus: "PAID", advanceMethod: method, advancePaidAt: new Date() },
        });
        if (!count) throw new HotelError("Advance is already marked as received");
        await tx.bookingPayment.create({
          data: { bookingId: r.bookingId, amount: r.advanceAmount, method, note: `Advance (${method === "UPI" ? "UPI" : "cash"})`, createdById: ctx.userId },
        });
        return { message: "Advance received" };
      }

      // accept
      if (r.status !== "PENDING") throw new HotelError("This request is already handled");
      if (r.checkIn < today()) throw new HotelError("The check-in date has passed. Reject this request and ask the guest to book again.");

      const room = await tx.room.findFirst({
        where: { id: body.roomId, outletId: ctx.outletId, isActive: true },
        include: { roomType: true },
      });
      if (!room) throw new HotelError("Room not found", 404);
      const clash = await findClash(tx, room.id, r.checkIn, r.checkOut);
      if (clash) throw new HotelError(clashMessage(clash), 409);

      const guestData = {
        name: r.guestName,
        email: r.guestEmail || undefined,
        address: r.guestAddress || undefined,
        idType: r.idType,
        idNumber: r.idNumber,
      };
      const guest = await tx.guest.upsert({
        where: { restaurantId_phone: { restaurantId: ctx.restaurantId, phone: r.guestPhone } },
        create: { restaurantId: ctx.restaurantId, phone: r.guestPhone, ...guestData },
        update: guestData,
      });

      const calendar = await nightlyRates(tx, room.roomTypeId, r.checkIn, r.checkOut);
      const typeRate = calendar.length ? sumRates(calendar) / calendar.length : Number(room.roomType.baseRate);
      const flat = body.ratePerNight !== undefined;
      const wantedRate = flat ? body.ratePerNight! : typeRate;
      const rateOk = !flat || wantedRate >= typeRate || (await canGiveDiscount(ctx, tx));
      const useCalendar = !flat || !rateOk;

      // Guest ka chuna meal plan — rate abhi ke room type se; hotel ne woh plan band kar diya toh bata do
      const plan = isMealPlan(r.mealPlan) ? r.mealPlan : "EP";
      const mealRate = planRate(room.roomType, plan);
      if (mealRate == null) throw new HotelError(`${room.roomType.name} no longer offers ${MEAL_LABEL[plan]}. Add the meal rate in Rooms & rates, or give a room type that has it.`);

      // Website par guest advance de chuka hai par room nahi ruka tha (lib/hotel/instant.ts) — wahi paisa is booking mein
      const prepaid = r.advanceStatus === "PAID" && !!r.razorpayPaymentId;
      const seq = await nextSeq(tx, `booking:${ctx.outletId}`);
      const booking = await tx.booking.create({
        data: {
          restaurantId: ctx.restaurantId,
          outletId: ctx.outletId,
          bookingNumber: `BK-${String(seq).padStart(4, "0")}`,
          guestId: guest.id,
          roomId: room.id,
          roomTypeId: room.roomTypeId,
          status: "RESERVED",
          source: "QR",
          checkIn: r.checkIn,
          checkOut: r.checkOut,
          adults: r.adults,
          children: r.children,
          otherGuests: readOtherGuests(r.otherGuests).length ? readOtherGuests(r.otherGuests) : undefined,
          mealPlan: plan,
          mealRate,
          ratePerNight: useCalendar ? (calendar[0]?.rate ?? typeRate) : wantedRate,
          nightRates: useCalendar && calendar.length ? toStored(calendar) : undefined,
          extraBedRate: room.roomType.extraBedRate,
          notes: r.notes,
          createdById: ctx.userId,
        },
      });

      await tx.bookingRequest.update({
        where: { id: r.id },
        data: {
          status: "ACCEPTED",
          bookingId: booking.id,
          roomId: room.id,
          roomTypeId: room.roomTypeId,
          decidedById: ctx.userId,
          decidedAt: new Date(),
          advanceAmount: prepaid ? r.advanceAmount : body.advanceAmount,
          advanceStatus: prepaid ? "PAID" : body.advanceAmount > 0 ? "PENDING" : "NONE",
        },
      });
      if (prepaid) {
        await tx.bookingPayment.create({
          data: { bookingId: booking.id, amount: r.advanceAmount, method: "ONLINE", note: `Advance (Razorpay ${r.razorpayPaymentId})`, createdById: ctx.userId },
        });
      }
      if (!rateOk) await askDiscount(tx, ctx, booking.id, "RATE", wantedRate, typeRate);
      return {
        message:
          `Booked · ${booking.bookingNumber}, room ${room.number}${rateOk ? "" : ` · rate ₹${wantedRate} sent for approval`}` +
          (unchecked.length ? ` · ${unchecked.join(" / ")} calendar could not be checked just now. Please check it there.` : ""),
        bookingId: booking.id,
      };
    });

    await db.auditLog.create({
      data: { userId: ctx.userId, restaurantId: ctx.restaurantId, action: `BOOKING_REQUEST_${body.action.toUpperCase().replace("-", "_")}`, entity: "BookingRequest", entityId: id },
    });
    if ("bookingId" in result) queueBookingWhatsApp(result.bookingId, "BOOKING_CONFIRM");
    // Room ki ginti badli — OTA par ginti (haath wali) dobara
    otaCountsChanged(ctx.outletId);
    return NextResponse.json({ success: true, data: result });
  } catch (error) {
    if (error instanceof HotelError) return jsonError(error.message, error.status);
    console.error("Update booking request error:", error);
    return jsonError("Something went wrong", 500);
  }
}
