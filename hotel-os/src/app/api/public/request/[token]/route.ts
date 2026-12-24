import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { jsonError } from "@/lib/api";
import { rateLimit, clientIp } from "@/lib/rate-limit";
import { dateKey, nightsBetween } from "@/lib/hotel";
import { createAdvanceOrder, getPaySettings, markAdvancePaid, payOptions, settleAdvance, upiInfo, verifyAdvance } from "@/lib/hotel/pay";
import { confirmInstant, instantOrder, settleInstant } from "@/lib/hotel/instant";
import { sitePath } from "@/lib/hotel/site";

// Customer ka status page (bina login) — token hi pehchaan hai. Advance yahin se: UPI / Cash / Razorpay
type Params = { params: Promise<{ token: string }> };

async function load(token: string) {
  if (!/^[A-Za-z0-9_-]{16,40}$/.test(token)) return null;
  return db.bookingRequest.findUnique({
    where: { token, outlet: { restaurant: { isActive: true } } },
    include: {
      outlet: {
        select: { name: true, phone: true, address: true, city: true, restaurant: { select: { name: true, phone: true, address: true, city: true, logo: true } } },
      },
    },
  });
}

export async function GET(_request: Request, { params }: Params) {
  try {
    const { token } = await params;
    let r = await load(token);
    if (!r) return jsonError("Booking request not found", 404);
    // Paisa de diya par page band ho gaya tha — hotel ke Razorpay se pooch lo (minute mein ek baar)
    if (r.status === "ACCEPTED" && r.razorpayOrderId && (r.advanceStatus === "PENDING" || r.advanceStatus === "CLAIMED") && (await settleAdvance(r.id))) {
      r = (await load(token)) ?? r;
    }
    // Website se "pay karke book": paisa de diya par page band ho gaya tha — Razorpay se pooch kar booking bana do
    if (r.status === "PENDING" && r.holdUntil && r.razorpayOrderId && r.advanceStatus !== "PAID" && (await settleInstant(r.id))) {
      r = (await load(token)) ?? r;
    }

    const [type, booking, settings] = await Promise.all([
      db.roomType.findUnique({ where: { id: r.roomTypeId }, select: { name: true } }),
      r.bookingId
        ? db.booking.findUnique({ where: { id: r.bookingId }, select: { bookingNumber: true, status: true, room: { select: { number: true } } } })
        : null,
      getPaySettings(r.restaurantId),
    ]);
    const chosen = !booking && r.roomId ? await db.room.findUnique({ where: { id: r.roomId }, select: { number: true } }) : null;
    const h = r.outlet.restaurant;
    const amount = Number(r.advanceAmount);
    const due = r.status === "ACCEPTED" && (r.advanceStatus === "PENDING" || r.advanceStatus === "CLAIMED");
    const options = payOptions(settings);
    // "Pay karke book" ka haal — room ruka hai (payment baaki) / hold nikal gaya
    const holding = r.status === "PENDING" && !!r.holdUntil && r.advanceStatus !== "PAID";
    const site = holding || (r.status === "CANCELLED" && r.holdUntil) ? await db.businessSite.findUnique({ where: { restaurantId: r.restaurantId }, select: { name: true, published: true, cancelPolicy: true } }) : null;

    return NextResponse.json({
      success: true,
      data: {
        status: r.status,
        rejectReason: r.rejectReason,
        instant: holding
          ? { amount, heldUntil: r.holdUntil!.toISOString(), expired: r.holdUntil!.getTime() <= Date.now(), policy: site?.cancelPolicy ?? null }
          : null,
        // Paisa aa gaya par room nahi ruka tha — hotel room dega ya refund karega
        paidWaiting: r.status === "PENDING" && r.advanceStatus === "PAID",
        siteUrl: site?.published ? sitePath(site.name) : null,
        hotel: {
          name: h.name,
          logo: h.logo,
          phone: r.outlet.phone || h.phone,
          address: [r.outlet.address || h.address, r.outlet.city || h.city].filter(Boolean).join(", "),
        },
        guestName: r.guestName,
        roomType: type?.name ?? "",
        roomNumber: booking?.room.number ?? chosen?.number ?? null,
        bookingNumber: booking?.bookingNumber ?? null,
        bookingCancelled: booking ? booking.status === "CANCELLED" || booking.status === "NO_SHOW" : false,
        checkIn: dateKey(r.checkIn),
        checkOut: dateKey(r.checkOut),
        nights: nightsBetween(r.checkIn, r.checkOut),
        adults: r.adults,
        children: r.children,
        estimate: Number(r.estimate),
        advance: {
          amount,
          status: r.advanceStatus,
          method: r.advanceMethod,
          options: due ? options : null,
          upi: due && options.upi && settings ? await upiInfo(settings, amount, `Advance ${booking?.bookingNumber ?? ""}`, h.name) : null,
        },
      },
    });
  } catch (error) {
    console.error("Public request status error:", error);
    return jsonError("Something went wrong", 500);
  }
}

const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("cancel") }),
  z.object({ action: z.literal("upi-paid") }),
  z.object({ action: z.literal("cash") }),
  z.object({ action: z.literal("razorpay-order") }),
  // Website se "pay karke book" — ruke hue room ka payment box
  z.object({ action: z.literal("instant-order") }),
  z.object({
    action: z.literal("razorpay-verify"),
    razorpayOrderId: z.string().min(1),
    razorpayPaymentId: z.string().min(1),
    razorpaySignature: z.string().min(1),
  }),
]);

export async function POST(request: Request, { params }: Params) {
  try {
    const { token } = await params;
    if (!(await rateLimit(`hotel-status:ip:${clientIp(request)}`, 30, 10 * 60_000))) {
      return jsonError("Too many tries. Please wait a few minutes.", 429);
    }
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError("Invalid request", 400);
    const body = parsed.data;

    const r = await load(token);
    if (!r) return jsonError("Booking request not found", 404);

    // ───── Website se "pay karke book" (room ruka hai, booking paisa aate hi) ─────
    const instant = r.status === "PENDING" && !!r.holdUntil;
    if (body.action === "instant-order") {
      const order = instant ? await instantOrder(r) : null;
      if (!order) return jsonError("The hold on your room has ended. Please book again.", 400);
      return NextResponse.json({ success: true, data: { ...order, name: r.outlet.restaurant.name, prefill: { name: r.guestName, contact: r.guestPhone } } });
    }
    if (body.action === "razorpay-verify" && (instant || (r.status === "CANCELLED" && r.holdUntil)) && !r.bookingId) {
      if (!r.razorpayOrderId || body.razorpayOrderId !== r.razorpayOrderId) return jsonError("Payment does not match this booking", 400);
      const s = await getPaySettings(r.restaurantId);
      if (!s?.razorpayKeySecretEnc || !verifyAdvance(s, body.razorpayOrderId, body.razorpayPaymentId, body.razorpaySignature)) {
        return jsonError("Payment could not be verified. If money was deducted, please call the hotel.", 400);
      }
      const state = await confirmInstant(r.id, body.razorpayPaymentId);
      return NextResponse.json({ success: true, data: { state } });
    }
    // Payment chal raha ho sakta hai — beech mein cancel nahi (room 15 minute mein apne aap chhoot jaata hai)
    if (body.action === "cancel" && instant && r.razorpayOrderId && r.advanceStatus !== "PAID" && r.holdUntil!.getTime() > Date.now()) {
      return jsonError("Your room is held while you pay. If you do not pay, the hold ends by itself.", 400);
    }
    if (body.action === "cancel" && r.status === "PENDING" && r.advanceStatus === "PAID") {
      return jsonError("Your payment has reached the hotel. Please call the hotel to cancel and get a refund.", 400);
    }

    if (body.action === "cancel") {
      // Sirf jab tak hotel ne jawab nahi diya — confirm ke baad reception se
      const { count } = await db.bookingRequest.updateMany({ where: { id: r.id, status: "PENDING" }, data: { status: "CANCELLED" } });
      if (!count) return jsonError("The hotel has already replied. Please call the reception to cancel.", 400);
      return NextResponse.json({ success: true });
    }

    if (r.status !== "ACCEPTED" || !r.bookingId) return jsonError("Your booking is not confirmed yet", 400);
    // Hamare apne check ne isi payment ko pehle hi "received" kar diya — guest ko galti nahi, safalta dikhe
    if (body.action === "razorpay-verify" && r.advanceStatus === "PAID" && r.razorpayPaymentId === body.razorpayPaymentId) {
      return NextResponse.json({ success: true });
    }
    if (r.advanceStatus === "PAID") return jsonError("Advance is already paid", 400);
    if (r.advanceStatus === "NONE") return jsonError("No advance is needed for this booking", 400);
    const settings = await getPaySettings(r.restaurantId);
    const options = payOptions(settings);
    const amount = Number(r.advanceAmount);

    if (body.action === "upi-paid" || body.action === "cash") {
      if (body.action === "upi-paid" && !options.upi) return jsonError("UPI is not available. Please choose another way.", 400);
      if (body.action === "cash" && !options.cash) return jsonError("Cash is not available. Please choose another way.", 400);
      // Hotel dashboard pe pakka karega
      await db.bookingRequest.update({
        where: { id: r.id },
        data: { advanceStatus: "CLAIMED", advanceMethod: body.action === "cash" ? "CASH" : "UPI" },
      });
      return NextResponse.json({ success: true });
    }

    if (!options.razorpay || !settings) return jsonError("Online payment is not available. Please choose another way.", 400);

    if (body.action === "razorpay-order") {
      // Pehle wale order ka paisa aa chuka ho (UPI app mein der se pura hua) toh dobara mat lo
      if (r.razorpayOrderId && (await settleAdvance(r.id, { force: true }))) return jsonError("Advance is already paid", 400);
      const booking = await db.booking.findUnique({ where: { id: r.bookingId }, select: { bookingNumber: true } });
      const order = await createAdvanceOrder(settings, amount, `adv_${r.id.slice(0, 30)}`, {
        requestId: r.id,
        bookingNumber: booking?.bookingNumber ?? "",
      });
      await db.bookingRequest.update({ where: { id: r.id }, data: { razorpayOrderId: order.orderId } });
      return NextResponse.json({
        success: true,
        data: { keyId: order.keyId, orderId: order.orderId, amount: order.amountPaise, name: r.outlet.restaurant.name, prefill: { name: r.guestName, contact: r.guestPhone } },
      });
    }

    // razorpay-verify — signature hotel owner ke secret se
    if (body.razorpayOrderId !== r.razorpayOrderId) return jsonError("Payment does not match this booking", 400);
    if (!verifyAdvance(settings, body.razorpayOrderId, body.razorpayPaymentId, body.razorpaySignature)) {
      return jsonError("Payment could not be verified. If money was deducted, please show the receipt at the reception.", 400);
    }
    // Do baar verify aaye toh bhi ek hi entry
    await markAdvancePaid(r.id, r.bookingId, amount, body.razorpayPaymentId);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Public request action error:", error);
    return jsonError("Something went wrong. Please try again.", 500);
  }
}
