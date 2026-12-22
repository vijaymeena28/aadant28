import type { BookingRequest, Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { nextSeq } from "@/lib/counter";
import { dateKey, findClash, lockRoom } from "@/lib/hotel";
import { HOLD_MINUTES, MAX_HOLDS_AT_ONCE, activeHolds } from "@/lib/hotel/hold";
import { freeRooms } from "@/lib/hotel/requests";
import { nightlyRates, sumRates, toStored } from "@/lib/hotel/rates";
import { isMealPlan, planRate } from "@/lib/hotel/meal-plans";
import { readOtherGuests } from "@/lib/hotel/other-guests";
import { refreshRoomCalendars } from "@/lib/hotel/ical";
import { hotelPreview } from "@/lib/hotel/preview";
import { capturedPayment, createAdvanceOrder, getPaySettings, payOptions } from "@/lib/hotel/pay";
import { advanceFor, advancePercentOf } from "@/lib/hotel/site-rules";
import { queueBookingWhatsApp } from "@/lib/hotel/wa-messages";
import { otaCountsChanged } from "@/lib/hotel/ota-counts";
import { notifyHotel } from "@/lib/push";

// Hotel ki website se "pay karke book" (instant booking): guest advance de toh booking turant pakki, staff ke Accept ke bina.
//  1. Guest form bhejta hai → request (PENDING) banti hai, ek khaali room 15 minute ke liye rukta hai (holdUntil) — us room ka
//     OTA calendar taaza padh kar, room ke taale + clash check ke saath. Phir hotel ke apne Razorpay mein order.
//  2. Paisa pakka (guest ka browser / hum khud Razorpay se poochhen) → confirmInstant(): booking banti hai, advance ki entry.
//  3. Paisa na aaye → 15 minute baad room apne aap khula. Paisa der se aaye aur room ja chuka ho → doosra khaali room;
//     woh bhi na ho toh request staff ke paas "paid" ke saath (room dein ya refund karein).
// Owner ka switch: My Website → "Confirm a booking at once" (business_sites.instantBooking). Band = purana request → Accept.

export type InstantSetup = { percent: number; policy: string | null; siteName: string };

// Is booking QR (website wala) par instant booking chalu hai? Nahi = null (purana request → Accept)
export async function instantSetup(restaurantId: string, qrId: string | null): Promise<InstantSetup | null> {
  if (!qrId) return null;
  const site = await db.businessSite.findUnique({
    where: { restaurantId },
    select: { name: true, published: true, bookingQrId: true, instantBooking: true, advancePercent: true, cancelPolicy: true },
  });
  if (!site || !site.published || !site.instantBooking || site.bookingQrId !== qrId) return null;
  if (!(await hotelPreview(restaurantId))) return null;
  if (!payOptions(await getPaySettings(restaurantId)).razorpay) return null;
  return { percent: advancePercentOf(site.advancePercent), policy: site.cancelPolicy, siteName: site.name };
}

type HoldTarget = Pick<BookingRequest, "id" | "outletId" | "roomTypeId" | "roomId" | "checkIn" | "checkOut">;

// Ek khaali room rok lo — guest ka chuna room pehle, phir usi type ke doosre (3 tak)
async function placeHold(r: HoldTarget) {
  const free = (await freeRooms(r.outletId, r.checkIn, r.checkOut)).filter((x) => x.roomTypeId === r.roomTypeId).map((x) => x.id);
  const order = [...(r.roomId && free.includes(r.roomId) ? [r.roomId] : []), ...free.filter((id) => id !== r.roomId)].slice(0, 3);
  for (const roomId of order) {
    // Is room ke OTA calendar (Booking.com / MMT…) abhi padho — clash check ghante bhar purani jaankari par na chale
    await refreshRoomCalendars(roomId, r.outletId).catch(() => []);
    const holdUntil = new Date(Date.now() + HOLD_MINUTES * 60_000);
    const held = await db.$transaction(async (tx) => {
      await lockRoom(tx, roomId);
      if (await findClash(tx, roomId, r.checkIn, r.checkOut)) return false;
      const { count } = await tx.bookingRequest.updateMany({ where: { id: r.id, status: "PENDING", bookingId: null }, data: { roomId, holdUntil } });
      return count > 0;
    });
    if (held) return { roomId, holdUntil };
  }
  return null;
}

// Request ban chuki — room roko aur hotel ke Razorpay mein order banao.
// NO_ROOM = koi room nahi bacha (request hata do); BUSY / PAY_DOWN = hold nahi, request purane tareeke se hotel ke paas jaaye.
export async function startInstant(r: HoldTarget & { restaurantId: string; estimate: number; guestName: string }, setup: InstantSetup) {
  if ((await activeHolds(db as unknown as Prisma.TransactionClient, r.outletId)) >= MAX_HOLDS_AT_ONCE) return { ok: false as const, reason: "BUSY" as const };
  const held = await placeHold(r);
  if (!held) return { ok: false as const, reason: "NO_ROOM" as const };
  const amount = advanceFor(r.estimate, setup.percent);
  try {
    const settings = await getPaySettings(r.restaurantId);
    if (!settings) throw new Error("no payment settings");
    const order = await createAdvanceOrder(settings, amount, `web_${r.id.slice(0, 30)}`, { requestId: r.id, guest: r.guestName.slice(0, 60) });
    await db.bookingRequest.update({ where: { id: r.id }, data: { razorpayOrderId: order.orderId, advanceAmount: amount } });
    return { ok: true as const, amount, holdUntil: held.holdUntil };
  } catch (error) {
    console.error("Instant booking Razorpay order error:", error instanceof Error ? error.message : error);
    // Razorpay nahi chala — room chhod do; request purane tareeke se (hotel Accept kare)
    await db.bookingRequest.update({ where: { id: r.id }, data: { holdUntil: null } });
    return { ok: false as const, reason: "PAY_DOWN" as const };
  }
}

// Guest ke payment box ke liye — wahi order (hold chalu ho tabhi)
export async function instantOrder(r: Pick<BookingRequest, "restaurantId" | "status" | "holdUntil" | "razorpayOrderId" | "advanceAmount" | "advanceStatus">) {
  if (r.status !== "PENDING" || !r.holdUntil || !r.razorpayOrderId || r.advanceStatus === "PAID") return null;
  const left = Math.floor((r.holdUntil.getTime() - Date.now()) / 1000);
  // Aakhri minute mein naya payment shuru nahi — paisa hold ke baad pahunchega
  if (left < 60) return null;
  const s = await getPaySettings(r.restaurantId);
  if (!s || !payOptions(s).razorpay) return null;
  return { keyId: s.razorpayKeyId!, orderId: r.razorpayOrderId, amount: Math.round(Number(r.advanceAmount) * 100), timeout: Math.max(60, left - 30) };
}

export type InstantResult = "BOOKED" | "ALREADY" | "NO_ROOM";

// Paisa pakka (signature ya Razorpay ke jawab se) → booking banao. Do baar aaye toh bhi ek hi booking.
export async function confirmInstant(requestId: string, paymentId: string): Promise<InstantResult> {
  const r0 = await db.bookingRequest.findUnique({ where: { id: requestId } });
  if (!r0) return "NO_ROOM";
  if (r0.status === "ACCEPTED" && r0.bookingId) return "ALREADY";
  if (r0.advanceStatus === "PAID") return "NO_ROOM";

  let made: { bookingId: string; bookingNumber: string; roomNumber: string } | "ALREADY" | null = null;
  if (r0.status === "PENDING") {
    // Ruka hua room pehle; hold nikal chuka aur room chala gaya ho toh usi type ka doosra khaali room
    const others = (await freeRooms(r0.outletId, r0.checkIn, r0.checkOut)).filter((x) => x.roomTypeId === r0.roomTypeId && x.id !== r0.roomId).map((x) => x.id);
    for (const roomId of [...(r0.roomId ? [r0.roomId] : []), ...others].slice(0, 4)) {
      made = await db
        .$transaction(async (tx) => {
          await lockRoom(tx, roomId);
          // Isi request ke do confirm (browser + hamara apna check) ek saath na chalein
          await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtext(${`instant:${requestId}`}))`;
          const r = await tx.bookingRequest.findUnique({ where: { id: requestId } });
          if (!r) return null;
          if (r.status === "ACCEPTED" && r.bookingId) return "ALREADY" as const;
          if (r.status !== "PENDING") return null;
          const room = await tx.room.findFirst({ where: { id: roomId, outletId: r.outletId, isActive: true, status: { not: "MAINTENANCE" } }, include: { roomType: true } });
          if (!room || room.roomTypeId !== r.roomTypeId) return null;
          if (await findClash(tx, room.id, r.checkIn, r.checkOut, undefined, undefined, r.id)) return null;
          return createBooking(tx, r, room, paymentId);
        })
        .catch((error) => {
          console.error(`Instant booking ${requestId} could not be created in room ${roomId}:`, error);
          return null;
        });
      if (made) break;
    }
  }
  if (made === "ALREADY") return "ALREADY";
  if (made) {
    const amount = Number(r0.advanceAmount);
    queueBookingWhatsApp(made.bookingId, "BOOKING_CONFIRM");
    otaCountsChanged(r0.outletId);
    await db.auditLog
      .create({ data: { restaurantId: r0.restaurantId, action: "BOOKING_REQUEST_INSTANT", entity: "BookingRequest", entityId: r0.id, details: { bookingNumber: made.bookingNumber, paymentId, amount } } })
      .catch(() => {});
    await notifyHotel(
      r0.restaurantId,
      { title: "New website booking (paid)", body: `${r0.guestName} · Room ${made.roomNumber} · ${dateKey(r0.checkIn)} → ${dateKey(r0.checkOut)} · ₹${amount.toFixed(0)} paid · ${made.bookingNumber}`, url: `/hotel/dashboard/bookings/${made.bookingId}`, tag: "booking-request" },
      "frontdesk",
      r0.outletId
    ).catch(() => {});
    return "BOOKED";
  }

  // Paisa aa gaya par room nahi mila (hold nikal gaya aur sab room bhar gaye / request band ho chuki thi) —
  // request staff ke paas "paid" ke saath: room dein (Accept) ya guest ko refund karein
  const { count } = await db.bookingRequest.updateMany({
    where: { id: requestId, bookingId: null, advanceStatus: { not: "PAID" } },
    data: { status: "PENDING", rejectReason: null, holdUntil: null, advanceStatus: "PAID", advanceMethod: "RAZORPAY", razorpayPaymentId: paymentId, advancePaidAt: new Date() },
  });
  if (count) {
    await notifyHotel(
      r0.restaurantId,
      { title: "Website payment received, no room held", body: `${r0.guestName} (${r0.guestPhone}) paid ₹${Number(r0.advanceAmount).toFixed(0)} but no room was free. Give a room or refund.`, url: "/hotel/dashboard/bookings?tab=requests", tag: "booking-request" },
      "frontdesk",
      r0.outletId
    ).catch(() => {});
  }
  return "NO_ROOM";
}

// Booking + advance ki entry (Accept wale raaste jaisa hisaab: rate calendar, meal plan) — transaction ke andar
async function createBooking(tx: Prisma.TransactionClient, r: BookingRequest, room: Prisma.RoomGetPayload<{ include: { roomType: true } }>, paymentId: string) {
  const guestData = { name: r.guestName, email: r.guestEmail || undefined, address: r.guestAddress || undefined, idType: r.idType, idNumber: r.idNumber };
  const guest = await tx.guest.upsert({
    where: { restaurantId_phone: { restaurantId: r.restaurantId, phone: r.guestPhone } },
    create: { restaurantId: r.restaurantId, phone: r.guestPhone, ...guestData },
    update: guestData,
  });
  const calendar = await nightlyRates(tx, room.roomTypeId, r.checkIn, r.checkOut);
  const typeRate = calendar.length ? sumRates(calendar) / calendar.length : Number(room.roomType.baseRate);
  // Guest ka chuna meal plan; hotel ne beech mein band kar diya ho toh sirf room
  const wanted = isMealPlan(r.mealPlan) ? r.mealPlan : "EP";
  const plan = planRate(room.roomType, wanted) == null ? "EP" : wanted;
  const mealRate = planRate(room.roomType, plan) ?? 0;
  const others = readOtherGuests(r.otherGuests);
  const seq = await nextSeq(tx, `booking:${r.outletId}`);
  const booking = await tx.booking.create({
    data: {
      restaurantId: r.restaurantId,
      outletId: r.outletId,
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
      otherGuests: others.length ? others : undefined,
      mealPlan: plan,
      mealRate,
      ratePerNight: calendar[0]?.rate ?? typeRate,
      nightRates: calendar.length ? toStored(calendar) : undefined,
      extraBedRate: room.roomType.extraBedRate,
      notes: ["Website booking, confirmed by online payment", r.notes].filter(Boolean).join(" · ").slice(0, 500),
    },
  });
  await tx.bookingRequest.update({
    where: { id: r.id },
    data: { status: "ACCEPTED", bookingId: booking.id, roomId: room.id, decidedAt: new Date(), advanceStatus: "PAID", advanceMethod: "RAZORPAY", razorpayPaymentId: paymentId, advancePaidAt: new Date() },
  });
  await tx.bookingPayment.create({ data: { bookingId: booking.id, amount: r.advanceAmount, method: "ONLINE", note: `Advance (Razorpay ${paymentId})` } });
  return { bookingId: booking.id, bookingNumber: booking.bookingNumber, roomNumber: room.number };
}

// Guest ne paisa de diya par uska page band ho gaya — hotel ke Razorpay se khud poochho (ek request ke liye 20 second mein ek baar)
const ASK_GAP_MS = 20_000;
const lastAsked = new Map<string, number>();

export async function settleInstant(requestId: string, opts: { force?: boolean } = {}): Promise<InstantResult | null> {
  const now = Date.now();
  if (!opts.force && now - (lastAsked.get(requestId) ?? 0) < ASK_GAP_MS) return null;
  if (lastAsked.size > 5000) lastAsked.clear();
  lastAsked.set(requestId, now);
  try {
    const r = await db.bookingRequest.findUnique({ where: { id: requestId }, select: { id: true, restaurantId: true, status: true, holdUntil: true, advanceStatus: true, advanceAmount: true, razorpayOrderId: true, bookingId: true } });
    if (!r || r.status !== "PENDING" || !r.holdUntil || !r.razorpayOrderId || r.bookingId || r.advanceStatus === "PAID") return null;
    if (!(await hotelPreview(r.restaurantId))) return null;
    const s = await getPaySettings(r.restaurantId);
    if (!s) return null;
    const paymentId = await capturedPayment(s, r.razorpayOrderId, Number(r.advanceAmount));
    return paymentId ? await confirmInstant(r.id, paymentId) : null;
  } catch (error) {
    // Key badal di / Razorpay band — agli baar dobara
    console.error("Instant booking settle error:", error instanceof Error ? error.message : error);
    return null;
  }
}

const WAITING: Prisma.BookingRequestWhereInput = { status: "PENDING", holdUntil: { not: null }, razorpayOrderId: { not: null }, bookingId: null, advanceStatus: { not: "PAID" } };

// Staff ka Requests screen khula hai — is property ke adhoore website payment dekh lo (30 second mein ek baar, 5 tak)
const lastSweep = new Map<string, number>();
export async function sweepInstant(outletId: string) {
  const now = Date.now();
  if (now - (lastSweep.get(outletId) ?? 0) < 30_000) return;
  if (lastSweep.size > 5000) lastSweep.clear();
  lastSweep.set(outletId, now);
  try {
    const rows = await db.bookingRequest.findMany({ where: { outletId, ...WAITING, createdAt: { gte: new Date(now - 48 * 3600_000) } }, orderBy: { createdAt: "desc" }, take: 5, select: { id: true } });
    for (const x of rows) await settleInstant(x.id, { force: true });
  } catch (error) {
    console.error("Instant booking sweep error:", error instanceof Error ? error.message : error);
  }
}

// Ghante wala kaam — sab hotels: adhoore payment ek baar aur dekho, phir 2 ghante se purani bina paise wali request band karo
export async function cronInstant(untilMs: number) {
  const now = Date.now();
  const rows = await db.bookingRequest.findMany({ where: { ...WAITING, createdAt: { gte: new Date(now - 48 * 3600_000) } }, orderBy: { createdAt: "desc" }, take: 100, select: { id: true, holdUntil: true } });
  let booked = 0;
  let closed = 0;
  for (const x of rows) {
    if (Date.now() > untilMs) break;
    const res = await settleInstant(x.id, { force: true });
    if (res === "BOOKED" || res === "ALREADY") booked++;
    else if (!res && x.holdUntil && x.holdUntil.getTime() < now - 2 * 3600_000) {
      const { count } = await db.bookingRequest.updateMany({ where: { id: x.id, ...WAITING }, data: { status: "CANCELLED", rejectReason: "The payment was not completed." } });
      closed += count;
    }
  }
  return { checked: rows.length, booked, closed };
}
