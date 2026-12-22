import type { OrderPaymentMode, Prisma, SiteCheckout } from "@prisma/client";
import { db } from "@/lib/db";
import { insertOrder, type PricedOrder } from "@/lib/create-order";
import { availableModes, createRazorpayOrder, fetchCapturedPayment, getPaymentSettings, markOrderPaid, notifyNewOrder, type PaymentSettingsRow } from "@/lib/payments";
import { nextTokenTable } from "@/lib/takeaway";
import { notifyRestaurant } from "@/lib/push";
import { WEBSITE_SOURCE } from "@/lib/my-site-rules";

// Restaurant ki website se aaya payment wala kaam (site_checkouts): parcel order ya table ki booking rakam.
// Pehle payment, phir asli order / booking — adhoora payment koi khula token ya booking nahi chhodta.
// Paisa pakka teen raaston se hota hai: (1) customer ka browser (signature), (2) Razorpay webhook, (3) hum khud Razorpay se
// poochhte hain (customer ka status page / staff ka dashboard) — customer page band kar de tab bhi order banta hai.
// Order banana ek hi baar: PAID → WORKING ka dawa + order ka clientRef ("site:<id>").

export type OnlineMode = "RAZORPAY_OWN" | "RAZORPAY_PLATFORM";
export type CheckoutMode = OnlineMode | "COUNTER";
export type TakeawayPayload = { priced: PricedOrder; pickup: string; note: string | null; platformFee?: number };
export type TablePayload = { time: string; guests: number; note: string | null; platformFee?: number };

export class CheckoutError extends Error {}

// Site pe kaunsa online payment chalega (owner ke Payments settings se). UPI ID wala nahi — usme owner haath se pakka karta hai.
export function onlineMode(s: PaymentSettingsRow): OnlineMode | null {
  const modes = availableModes(s);
  return modes.includes("RAZORPAY_OWN") ? "RAZORPAY_OWN" : modes.includes("RAZORPAY_PLATFORM") ? "RAZORPAY_PLATFORM" : null;
}

export async function startCheckout(p: {
  restaurantId: string;
  outletId: string;
  businessName: string;
  kind: "TAKEAWAY" | "TABLE";
  mode: CheckoutMode;
  amount: number;
  name: string;
  phone: string;
  payload: TakeawayPayload | TablePayload;
}) {
  const row = await db.siteCheckout.create({
    data: {
      restaurantId: p.restaurantId,
      outletId: p.outletId,
      kind: p.kind,
      mode: p.mode,
      // Lene aane par paisa — payment ka intezaar nahi
      status: p.mode === "COUNTER" ? "PAID" : "CREATED",
      amount: p.amount,
      customerName: p.name,
      customerPhone: p.phone,
      payload: p.payload as unknown as Prisma.InputJsonValue,
    },
  });
  if (p.mode === "COUNTER") {
    await fulfil(row.id);
    return { id: row.id, razorpay: null };
  }
  try {
    const settings = await getPaymentSettings(p.restaurantId);
    const rzp = await createRazorpayOrder({ mode: p.mode, settings, orderId: row.id, orderNumber: 0, amount: p.amount });
    await db.siteCheckout.update({
      where: { id: row.id },
      data: { razorpayOrderId: rzp.razorpayOrderId, payload: { ...p.payload, platformFee: rzp.platformFee } as unknown as Prisma.InputJsonValue },
    });
    return { id: row.id, razorpay: { keyId: rzp.keyId, orderId: rzp.razorpayOrderId, amount: rzp.amountPaise, currency: "INR", name: p.businessName } };
  } catch (error) {
    console.error("Site checkout Razorpay error:", error instanceof Error ? error.message : error);
    await db.siteCheckout.update({ where: { id: row.id }, data: { status: "CANCELLED" } });
    throw new CheckoutError("Online payment is not available right now. Please call the restaurant.");
  }
}

// Paisa pakka (signature ya Razorpay ke jawab se) — phir order / booking banao
export async function checkoutPaid(id: string, paymentId: string) {
  await db.siteCheckout.updateMany({ where: { id, status: "CREATED" }, data: { status: "PAID", paidAt: new Date(), razorpayPaymentId: paymentId } });
  return fulfil(id);
}

async function fulfil(id: string) {
  // Ek hi chale — PAID → WORKING. 2 minute se atka WORKING (server beech mein ruk gaya) dobara le lo.
  const stuck = new Date(Date.now() - 2 * 60_000);
  const claim = await db.siteCheckout.updateMany({
    where: { id, OR: [{ status: "PAID" }, { status: "WORKING", updatedAt: { lt: stuck } }] },
    data: { status: "WORKING" },
  });
  if (claim.count === 0) return false;
  const c = await db.siteCheckout.findUnique({ where: { id } });
  if (!c) return false;
  try {
    if (c.kind === "TAKEAWAY") await makeOrder(c);
    else await makeBooking(c);
    return true;
  } catch (error) {
    console.error(`Site checkout ${id} could not be completed:`, error);
    // Wapas PAID — agli jaanch (sweepCheckouts) dobara koshish karegi; staff ko bata do, paisa aa chuka hai
    await db.siteCheckout.updateMany({ where: { id, status: "WORKING" }, data: { status: "PAID" } });
    if (c.mode !== "COUNTER") {
      await notifyRestaurant(
        c.restaurantId,
        { title: "Website payment needs a look", body: `${c.customerName} (${c.customerPhone}) paid ₹${Number(c.amount).toFixed(0)} on your website, but the ${c.kind === "TAKEAWAY" ? "order" : "table booking"} was not created yet.`, url: c.kind === "TAKEAWAY" ? "/dashboard/orders" : "/dashboard/reservations", tag: `site-checkout-${c.id}` },
        c.kind === "TAKEAWAY" ? "orders" : "reservations",
        c.outletId
      ).catch(() => {});
    }
    return false;
  }
}

// Parcel order: naya token ("Parcel #12"), order kitchen mein. Wahi order dobara na bane — clientRef.
async function makeOrder(c: SiteCheckout) {
  const pl = c.payload as unknown as TakeawayPayload;
  const ref = `site:${c.id}`;
  let orderId = (await db.order.findUnique({ where: { clientRef: ref }, select: { id: true } }))?.id;
  const fresh = !orderId;
  if (!orderId) {
    const token = await nextTokenTable(c.outletId, "TAKEAWAY", "WEBSITE");
    const order = await insertOrder({
      restaurantId: c.restaurantId,
      outletId: c.outletId,
      tableId: token.id,
      priced: pl.priced,
      paymentMode: c.mode as OrderPaymentMode,
      customerName: c.customerName,
      customerPhone: c.customerPhone,
      specialInstruction: ["Website order", pl.pickup, pl.note].filter(Boolean).join(" · ").slice(0, 300),
      session: { orderType: "TAKEAWAY", source: "WEBSITE" },
      clientRef: ref,
    });
    orderId = order.id;
  }
  if (c.mode === "COUNTER") {
    if (fresh) await notifyNewOrder(orderId);
  } else {
    await db.onlinePayment.updateMany({ where: { orderId, razorpayOrderId: null }, data: { razorpayOrderId: c.razorpayOrderId, platformFee: pl.platformFee ?? 0 } });
    // AWAITING_PAYMENT → NEW, kitchen + staff ko khabar
    await markOrderPaid({ orderId, razorpayPaymentId: c.razorpayPaymentId ?? undefined });
  }
  await db.siteCheckout.update({ where: { id: c.id }, data: { status: "DONE", orderId } });
}

// Table ki booking rakam aa gayi — booking seedha pakki (BOOKED)
async function makeBooking(c: SiteCheckout) {
  const pl = c.payload as unknown as TablePayload;
  const time = new Date(pl.time);
  const paid = `Booking amount ₹${Number(c.amount).toFixed(0)} paid online`;
  await db.$transaction(async (tx) => {
    const r = await tx.reservation.create({
      data: {
        restaurantId: c.restaurantId,
        outletId: c.outletId,
        type: "RESERVATION",
        status: "BOOKED",
        name: c.customerName,
        phone: c.customerPhone,
        partySize: pl.guests,
        time,
        note: [pl.note, paid].filter(Boolean).join(" · "),
        createdBy: WEBSITE_SOURCE,
      },
    });
    await tx.siteCheckout.update({ where: { id: c.id }, data: { status: "DONE", reservationId: r.id } });
  });
  const when = time.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
  await notifyRestaurant(
    c.restaurantId,
    { title: "New table booking (paid)", body: `${c.customerName} · ${pl.guests} guest${pl.guests === 1 ? "" : "s"} · ${when} · ₹${Number(c.amount).toFixed(0)} paid`, url: "/dashboard/reservations", tag: "site-table-request" },
    "reservations",
    c.outletId
  ).catch(() => {});
}

// Razorpay se poochho ki paisa aaya ya nahi (gapMs se zyada baar nahi), aur atka hua kaam poora karo
export async function settleCheckout(id: string, gapMs = 30_000) {
  try {
    const c = await db.siteCheckout.findUnique({ where: { id } });
    if (!c) return;
    if (c.status === "PAID" || c.status === "WORKING") {
      await fulfil(id);
      return;
    }
    if (c.status !== "CREATED" || !c.razorpayOrderId || c.mode === "COUNTER") return;
    if (c.checkedAt && Date.now() - c.checkedAt.getTime() < gapMs) return;
    await db.siteCheckout.update({ where: { id }, data: { checkedAt: new Date() } });
    const settings = await getPaymentSettings(c.restaurantId);
    const paymentId = await fetchCapturedPayment(c.mode as OrderPaymentMode, settings, c.razorpayOrderId, Number(c.amount));
    if (paymentId) await checkoutPaid(id, paymentId);
  } catch (error) {
    // Key badal di / Razorpay band — agli baar dobara
    console.error("Site checkout settle error:", error instanceof Error ? error.message : error);
  }
}

// Razorpay webhook (owner ka ya AADANT28 ka) — sirf ishaara; paisa hum khud Razorpay se pakka karte hain (rakam bhi).
// ownerRestaurantId = jis owner ke webhook pe aaya; null = AADANT28 ka platform webhook.
export async function siteCheckoutEvent(event: { event?: string; payload?: { payment?: { entity?: { order_id?: string } }; order?: { entity?: { id?: string } } } }, ownerRestaurantId: string | null) {
  if (event.event !== "payment.captured" && event.event !== "order.paid") return;
  const razorpayOrderId = event.payload?.payment?.entity?.order_id || event.payload?.order?.entity?.id;
  if (!razorpayOrderId) return;
  const c = await db.siteCheckout.findUnique({ where: { razorpayOrderId }, select: { id: true, restaurantId: true, mode: true } });
  if (!c) return;
  const allowed = ownerRestaurantId ? c.restaurantId === ownerRestaurantId && c.mode === "RAZORPAY_OWN" : c.mode === "RAZORPAY_PLATFORM";
  if (allowed) await settleCheckout(c.id, 0);
}

// Staff ka dashboard khula ho toh (orders / reservations ka poll) — is restaurant ke adhoore website payment dekh lo.
// Har server par 30 second mein ek baar, ek baar mein 3 tak.
const lastSweep = new Map<string, number>();
export async function sweepCheckouts(restaurantId: string) {
  const now = Date.now();
  if (now - (lastSweep.get(restaurantId) ?? 0) < 30_000) return;
  if (lastSweep.size > 5000) lastSweep.clear();
  lastSweep.set(restaurantId, now);
  try {
    const rows = await db.siteCheckout.findMany({
      where: {
        restaurantId,
        OR: [
          // Payment shuru hua, nateeja nahi pata — 40 second se 3 ghante purane
          { status: "CREATED", razorpayOrderId: { not: null }, createdAt: { gte: new Date(now - 3 * 3600_000), lte: new Date(now - 40_000) }, OR: [{ checkedAt: null }, { checkedAt: { lt: new Date(now - 60_000) } }] },
          // Paisa aa gaya par order / booking nahi bani
          { status: { in: ["PAID", "WORKING"] }, updatedAt: { lt: new Date(now - 30_000) }, createdAt: { gte: new Date(now - 24 * 3600_000) } },
        ],
      },
      select: { id: true },
      orderBy: { createdAt: "desc" },
      take: 3,
    });
    for (const r of rows) await settleCheckout(r.id, 60_000);
  } catch (error) {
    console.error("Site checkout sweep error:", error instanceof Error ? error.message : error);
  }
}

// Customer ko dikhane layak haal — koi andar ki id / secret nahi
export async function checkoutStatus(id: string, restaurantId: string) {
  const c = await db.siteCheckout.findFirst({ where: { id, restaurantId } });
  if (!c) return null;
  const order = c.orderId
    ? await db.order.findUnique({ where: { id: c.orderId }, select: { orderNumber: true, status: true, total: true, paidOnline: true, session: { select: { table: { select: { label: true } } } }, items: { select: { itemName: true, variantName: true, quantity: true } } } })
    : null;
  const booking = c.reservationId ? await db.reservation.findUnique({ where: { id: c.reservationId }, select: { time: true, partySize: true, status: true } }) : null;
  return {
    id: c.id,
    kind: c.kind,
    // PAYMENT (payment baaki) / CONFIRMING (paisa aaya, order ban raha) / DONE / CANCELLED
    state: c.status === "CREATED" ? "PAYMENT" : c.status === "DONE" ? "DONE" : c.status === "CANCELLED" ? "CANCELLED" : "CONFIRMING",
    amount: Number(c.amount),
    payAtPickup: c.mode === "COUNTER",
    order: order ? { number: order.orderNumber, token: order.session.table.label, status: order.status, total: Number(order.total), paid: order.paidOnline, items: order.items.map((i) => ({ name: i.variantName ? `${i.itemName} (${i.variantName})` : i.itemName, qty: i.quantity })) } : null,
    booking: booking ? { time: booking.time.toISOString(), guests: booking.partySize, status: booking.status } : null,
  };
}
