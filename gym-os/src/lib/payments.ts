import Razorpay from "razorpay";
import { createHmac, timingSafeEqual } from "crypto";
import QRCode from "qrcode";
import { OrderPaymentMode } from "@prisma/client";
import { db } from "@/lib/db";
import { decrypt } from "@/lib/crypto";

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
