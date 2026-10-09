import Razorpay from "razorpay";
import { createHmac, timingSafeEqual } from "crypto";
import QRCode from "qrcode";
import { db } from "@/lib/db";
import { decrypt } from "@/lib/crypto";

// Hotel ka advance — paisa hotel owner ke apne UPI / Razorpay account mein jaata hai (AADANT28 beech mein nahi).
// Settings "payment_settings" table mein (restaurantId = hotel ka id).

export type HotelPaySettings = NonNullable<Awaited<ReturnType<typeof getPaySettings>>>;

export function getPaySettings(restaurantId: string) {
  return db.paymentSettings.findUnique({ where: { restaurantId } });
}

// Customer ko kaunse tareeke dikhane hain
export function payOptions(s: HotelPaySettings | null) {
  return {
    upi: !!(s?.upiEnabled && s.upiId),
    razorpay: !!(s?.razorpayEnabled && s.razorpayKeyId && s.razorpayKeySecretEnc),
    // Cash (reception pe) — band na kiya ho toh hamesha
    cash: s ? s.counterEnabled : true,
  };
}

// UPI link + QR — GPay/PhonePe/Paytm mein rakam pehle se bhari aati hai
export async function upiInfo(s: HotelPaySettings, amount: number, note: string, fallbackName: string) {
  const enc = encodeURIComponent;
  const link =
    `upi://pay?pa=${s.upiId}&pn=${enc(s.upiPayeeName || fallbackName)}` +
    `&am=${amount.toFixed(2)}&cu=INR&tn=${enc(note.slice(0, 50))}`;
  const qr = await QRCode.toDataURL(link, { width: 300, margin: 1 });
  return { link, qr, upiId: s.upiId!, payeeName: s.upiPayeeName || fallbackName };
}

function creds(s: HotelPaySettings) {
  return { keyId: s.razorpayKeyId!, keySecret: decrypt(s.razorpayKeySecretEnc!) };
}

// Hotel owner ke Razorpay account mein order
export async function createAdvanceOrder(s: HotelPaySettings, amount: number, receipt: string, notes: Record<string, string>) {
  const { keyId, keySecret } = creds(s);
  const client = new Razorpay({ key_id: keyId, key_secret: keySecret });
  const order = await client.orders.create({ amount: Math.round(amount * 100), currency: "INR", receipt: receipt.slice(0, 40), notes });
  return { keyId, orderId: order.id, amountPaise: Math.round(amount * 100) };
}

export function verifyAdvance(s: HotelPaySettings, orderId: string, paymentId: string, signature: string) {
  const { keySecret } = creds(s);
  const expected = createHmac("sha256", keySecret).update(`${orderId}|${paymentId}`).digest("hex");
  const a = Buffer.from(expected);
  const b = Buffer.from(signature || "");
  return a.length === b.length && timingSafeEqual(a, b);
}
