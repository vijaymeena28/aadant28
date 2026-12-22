import Razorpay from "razorpay";
import { createHmac, timingSafeEqual } from "crypto";
import QRCode from "qrcode";
import { OrderPaymentMode, Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { decrypt } from "@/lib/crypto";
import { nextSeq } from "@/lib/counter";
import { todayKey } from "@/lib/time";
import { notifyRestaurant } from "@/lib/push";
import { onOrderToKitchen } from "@/lib/inventory";
import { stationsFor } from "@/lib/kitchen-stations";
import { afterResponse } from "@/lib/after-response";
import { getRoundInfo } from "@/lib/order-rounds";
import { lockTable } from "@/lib/locks";
import { placeLabel } from "@/lib/place-label";

export type PaymentSettingsRow = NonNullable<Awaited<ReturnType<typeof db.paymentSettings.findUnique>>>;

// Settings row nahi hai toh default — sirf "pay at counter" (purana behaviour)
export async function getPaymentSettings(restaurantId: string) {
  return (
    (await db.paymentSettings.findUnique({ where: { restaurantId } })) ?? {
      restaurantId,
      counterEnabled: true,
      upiEnabled: false,
      upiId: null,
      upiPayeeName: null,
      razorpayEnabled: false,
      razorpayKeyId: null,
      razorpayKeySecretEnc: null,
      razorpayWebhookSecretEnc: null,
      platformEnabled: false,
      linkedAccountId: null,
      linkedProductId: null,
      linkedAccountStatus: null,
      settlementAccountLast4: null,
      updatedAt: new Date(),
    }
  );
}

export function platformReady() {
  return !!(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);
}

// Customer ko kaunse options dikhane hain — koi secret bahar nahi jaata
export function availableModes(s: PaymentSettingsRow) {
  const modes: OrderPaymentMode[] = [];
  if (s.upiEnabled && s.upiId) modes.push("UPI_DIRECT");
  if (s.razorpayEnabled && s.razorpayKeyId && s.razorpayKeySecretEnc) {
    modes.push("RAZORPAY_OWN");
  } else if (s.platformEnabled && s.linkedAccountId && s.linkedAccountStatus === "activated" && platformReady()) {
    modes.push("RAZORPAY_PLATFORM");
  }
  if (s.counterEnabled) modes.push("COUNTER");
  return modes;
}

export function platformFeePercent() {
  const n = parseFloat(process.env.PLATFORM_FEE_PERCENT || "3");
  return Number.isFinite(n) && n >= 0 && n < 50 ? n : 3;
}

export function platformClient() {
  return new Razorpay({
    key_id: process.env.RAZORPAY_KEY_ID!,
    key_secret: process.env.RAZORPAY_KEY_SECRET!,
  });
}

// Mode ke hisaab se Razorpay keys
function razorpayCreds(mode: OrderPaymentMode, s: PaymentSettingsRow) {
  if (mode === "RAZORPAY_OWN") {
    return { keyId: s.razorpayKeyId!, keySecret: decrypt(s.razorpayKeySecretEnc!) };
  }
  return { keyId: process.env.RAZORPAY_KEY_ID!, keySecret: process.env.RAZORPAY_KEY_SECRET! };
}

const toPaise = (rupees: number) => Math.round(rupees * 100);

// Razorpay order banao — platform mode mein Route transfer se paisa seedha restaurant ke account mein
export async function createRazorpayOrder(params: {
  mode: OrderPaymentMode;
  settings: PaymentSettingsRow;
  orderId: string;
  orderNumber: number;
  amount: number;
}) {
  const { mode, settings, orderId, orderNumber, amount } = params;
  const { keyId, keySecret } = razorpayCreds(mode, settings);
  const client = new Razorpay({ key_id: keyId, key_secret: keySecret });
  const amountPaise = toPaise(amount);

  let platformFee = 0;
  const base = {
    amount: amountPaise,
    currency: "INR",
    receipt: `ord_${orderId.slice(0, 30)}`,
    notes: { orderId, orderNumber: String(orderNumber), restaurantId: settings.restaurantId },
  };

  let rzpOrder;
  if (mode === "RAZORPAY_PLATFORM") {
    const feePaise = Math.round((amountPaise * platformFeePercent()) / 100);
    platformFee = feePaise / 100;
    rzpOrder = await client.orders.create({
      ...base,
      transfers: [
        {
          account: settings.linkedAccountId!,
          amount: amountPaise - feePaise,
          currency: "INR",
          on_hold: false,
          notes: { orderId },
        },
      ],
    });
  } else {
    rzpOrder = await client.orders.create(base);
  }
  return { keyId, razorpayOrderId: rzpOrder.id, amountPaise, platformFee };
}

// Razorpay se seedha poochho — is Razorpay order ka paisa "captured" hua? (customer ka page band ho gaya ho tab bhi).
// Mila aur rakam wahi hai toh payment id, warna null. 5 second mein jawab na aaye toh null (agli baar dobara).
export async function fetchCapturedPayment(mode: OrderPaymentMode, s: PaymentSettingsRow, razorpayOrderId: string, amount: number) {
  if (mode === "RAZORPAY_OWN" ? !(s.razorpayKeyId && s.razorpayKeySecretEnc) : mode !== "RAZORPAY_PLATFORM" || !platformReady()) return null;
  const { keyId, keySecret } = razorpayCreds(mode, s);
  const client = new Razorpay({ key_id: keyId, key_secret: keySecret });
  const list = await Promise.race([
    client.orders.fetchPayments(razorpayOrderId),
    new Promise<null>((resolve) => setTimeout(() => resolve(null), 5000)),
  ]);
  const paid = list?.items.find((p) => p.status === "captured" && Number(p.amount) === toPaise(amount));
  return paid?.id ?? null;
}

export function verifyCheckoutSignature(
  mode: OrderPaymentMode,
  settings: PaymentSettingsRow,
  razorpayOrderId: string,
  razorpayPaymentId: string,
  signature: string
) {
  const { keySecret } = razorpayCreds(mode, settings);
  const expected = createHmac("sha256", keySecret).update(`${razorpayOrderId}|${razorpayPaymentId}`).digest("hex");
  return safeEqual(expected, signature);
}

// AADANT28 ke apne Razorpay account ka checkout (subscription) signature
export function verifyPlatformCheckout(razorpayOrderId: string, razorpayPaymentId: string, signature: string) {
  const secret = process.env.RAZORPAY_KEY_SECRET;
  if (!secret) return false; // secret na ho toh koi signature sahi nahi — khaali key se bana signature koi bhi bana sakta hai
  const expected = createHmac("sha256", secret)
    .update(`${razorpayOrderId}|${razorpayPaymentId}`)
    .digest("hex");
  return safeEqual(expected, signature);
}

export function verifyWebhookSignature(rawBody: string, signature: string, secret: string) {
  const expected = createHmac("sha256", secret).update(rawBody).digest("hex");
  return safeEqual(expected, signature);
}

function safeEqual(a: string, b: string) {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b || "");
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

// UPI deep link + QR — GPay/PhonePe/Paytm mein amount pehle se bhara aata hai
export async function upiPaymentInfo(s: PaymentSettingsRow, amount: number, note: string) {
  // pa raw rakho (kuch UPI apps "%40" nahi samajhte) — UPI ID save karte waqt validate hota hai
  const enc = encodeURIComponent;
  const link =
    `upi://pay?pa=${s.upiId}&pn=${enc(s.upiPayeeName || "Restaurant")}` +
    `&am=${amount.toFixed(2)}&cu=INR&tn=${enc(note.slice(0, 50))}`;
  const qr = await QRCode.toDataURL(link, { width: 300, margin: 1 });
  return { link, qr, upiId: s.upiId!, payeeName: s.upiPayeeName || null };
}

// Order ko kitchen mein bhejo — KOT + customer stats. Counter order turant, online order payment ke baad
export async function activateOrderSideEffects(tx: Prisma.TransactionClient, orderId: string) {
  const order = await tx.order.findUniqueOrThrow({
    where: { id: orderId },
    include: {
      items: { include: { addons: true } },
      session: { select: { table: { select: { label: true } } } },
    },
  });

  const kotNumber = await nextSeq(tx, `kot:${order.outletId}:${todayKey()}`);
  // Har item ka kitchen station (Bar / Tandoor…) — alag KOT aur kitchen screen ke liye
  const stations = await stationsFor(tx, order.items.map((oi) => oi.menuItemId));
  await tx.kOT.create({
    data: {
      kotNumber,
      orderId: order.id,
      outletId: order.outletId,
      tableLabel: order.session.table.label,
      items: order.items.map((oi) => ({
        name: oi.itemName,
        variant: oi.variantName,
        qty: oi.quantity,
        addons: oi.addons.map((a) => a.addonName),
        instruction: oi.specialInstruction,
        parts: oi.comboParts,
        station: stations.get(oi.menuItemId) ?? "",
      })),
      instructions: order.specialInstruction,
    },
  });

  if (order.customerId) {
    await tx.customer.update({
      where: { id: order.customerId },
      data: { totalOrders: { increment: 1 }, totalSpend: { increment: order.total } },
    });
  }

  // Inventory: owner ne "kitchen mein jaate hi" chuna ho toh recipe se maal ghatao
  await onOrderToKitchen(tx, order.restaurantId, order.id);

  return order;
}

// Staff ko push — response ke baad bheja jaata hai, customer ka "Order placed" iska wait nahi karta
export async function notifyNewOrder(orderId: string) {
  afterResponse(async () => {
    const order = await db.order.findUnique({
      where: { id: orderId },
      include: { items: true, session: { select: { table: { select: { label: true } } } } },
    });
    if (!order) return;
    // Same table pe pehle se chalu order ho toh "extra order" — naya customer nahi
    const round = (await getRoundInfo([order])).get(order.id)?.round ?? 1;
    const table = order.session.table.label;
    await notifyRestaurant(order.restaurantId, {
      // Payment ka tareeka bhi — owner ko notification se hi pata chale
      title: `${round > 1 ? `${placeLabel(table)} — extra order (Round ${round})` : `New order #${order.orderNumber} · ${placeLabel(table)}`} · ${
        order.paidOnline ? "Paid online ✓" : order.paymentMode === "COUNTER" ? "Pay at counter" : "Online payment"
      }`,
      body: `${order.items.map((i) => `${i.quantity}× ${i.itemName}`).join(", ")} • ₹${Number(order.total).toFixed(0)}`,
      url: "/dashboard/orders",
      tag: `order-${order.id}`,
    }, "orders", order.outletId).catch((err) => console.error("Order push error:", err));
  });
}

// Payment confirm hua — idempotent (verify + webhook dono call kar sakte hain)
// Return: true agar is call ne order activate kiya
export async function markOrderPaid(params: {
  orderId: string;
  razorpayPaymentId?: string;
  confirmedBy?: string;
}) {
  const { orderId, razorpayPaymentId, confirmedBy } = params;

  const activated = await db.$transaction(async (tx) => {
    // Billing settle ke saath takraav na ho (settle is order ko cancel na kar de)
    const target = await tx.order.findUnique({ where: { id: orderId }, select: { tableId: true } });
    if (!target) return false;
    await lockTable(tx, target.tableId);

    // Verify + webhook ek saath aaye toh sirf ek hi PAID mark kare (doosra count 0 pe laut jaaye)
    const claimed = await tx.onlinePayment.updateMany({
      where: { orderId, status: { not: "PAID" } },
      data: {
        status: "PAID",
        paidAt: new Date(),
        razorpayPaymentId: razorpayPaymentId ?? undefined,
        confirmedBy: confirmedBy ?? undefined,
      },
    });
    if (claimed.count === 0) return false;

    // Order abhi bhi payment ka wait kar raha ho tabhi kitchen mein bhejo
    const moved = await tx.order.updateMany({
      where: { id: orderId, status: "AWAITING_PAYMENT" },
      data: { status: "NEW", paidOnline: true },
    });
    if (moved.count === 0) {
      // Order pehle cancel ho chuka tha — paisa aa gaya, refund karna padega
      console.error(`Payment received for non-pending order ${orderId} — refund needed`);
      await tx.order.update({ where: { id: orderId }, data: { paidOnline: true } });
      return false;
    }

    await tx.orderStatusHistory.create({
      data: { orderId, fromStatus: "AWAITING_PAYMENT", toStatus: "NEW", changedBy: confirmedBy ?? null },
    });
    await activateOrderSideEffects(tx, orderId);
    return true;
  });

  if (activated) await notifyNewOrder(orderId);
  return activated;
}

// Webhook se — Razorpay order id se payment dhundho.
// ownerRestaurantId = jis owner ke webhook pe event aaya (uske apne secret se sign hua); null = AADANT28 ka platform webhook.
// Owner apna secret khud jaanta hai, isliye uske webhook se sirf USI ke RAZORPAY_OWN payment paid ho sakte hain —
// warna koi bhi owner kisi doosre business ke order ko bina paise "paid" kar deta.
export async function markPaidByRazorpayOrder(razorpayOrderId: string, razorpayPaymentId: string, ownerRestaurantId: string | null) {
  const payment = await db.onlinePayment.findUnique({ where: { razorpayOrderId } });
  if (!payment) return false;
  const allowed = ownerRestaurantId
    ? payment.restaurantId === ownerRestaurantId && payment.mode === "RAZORPAY_OWN"
    : payment.mode === "RAZORPAY_PLATFORM";
  if (!allowed) {
    console.warn("Razorpay webhook ignored: payment does not belong to this webhook", { razorpayOrderId, ownerRestaurantId });
    return false;
  }
  return markOrderPaid({ orderId: payment.orderId, razorpayPaymentId });
}

// Payment nahi hua — order cancel
export async function cancelUnpaidOrder(orderId: string, changedBy?: string) {
  return db.$transaction(async (tx) => {
    const res = await tx.order.updateMany({
      where: { id: orderId, status: "AWAITING_PAYMENT" },
      data: { status: "CANCELLED" },
    });
    if (res.count === 0) return false;
    await tx.onlinePayment.updateMany({
      where: { orderId, status: { in: ["CREATED", "CLAIMED", "FAILED"] } },
      data: { status: "CANCELLED" },
    });
    await tx.orderStatusHistory.create({
      data: { orderId, fromStatus: "AWAITING_PAYMENT", toStatus: "CANCELLED", changedBy: changedBy ?? null },
    });
    return true;
  });
}

// Webhook event (platform ya owner ka) — payment captured hua toh order paid
type RazorpayEvent = {
  event?: string;
  payload?: {
    payment?: { entity?: { id?: string; order_id?: string } };
    order?: { entity?: { id?: string } };
  };
};

export async function handlePaymentEvent(event: RazorpayEvent, ownerRestaurantId: string | null) {
  if (event.event !== "payment.captured" && event.event !== "order.paid") return;
  const paymentId = event.payload?.payment?.entity?.id;
  const orderId = event.payload?.payment?.entity?.order_id || event.payload?.order?.entity?.id;
  if (paymentId && orderId) await markPaidByRazorpayOrder(orderId, paymentId, ownerRestaurantId);
}
