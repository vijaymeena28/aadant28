import Razorpay from "razorpay";
import { createHmac, timingSafeEqual } from "crypto";
import QRCode from "qrcode";
import { db } from "@/lib/db";
import { decrypt } from "@/lib/crypto";
import { hotelPreview } from "@/lib/hotel/preview";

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

// Advance "received" + booking mein payment ki entry — do baar aaye (guest ka page, hamara apna check) toh bhi ek hi entry
export async function markAdvancePaid(requestId: string, bookingId: string, amount: number, paymentId: string) {
  return db.$transaction(async (tx) => {
    const { count } = await tx.bookingRequest.updateMany({
      where: { id: requestId, advanceStatus: { not: "PAID" } },
      data: { advanceStatus: "PAID", advanceMethod: "RAZORPAY", razorpayPaymentId: paymentId, advancePaidAt: new Date() },
    });
    if (count) {
      await tx.bookingPayment.create({
        data: { bookingId, amount, method: "ONLINE", note: `Advance (Razorpay ${paymentId})` },
      });
    }
    return count > 0;
  });
}

// Guest ne Razorpay pe paisa de diya par uska page band ho gaya (verify hum tak nahi aaya) — hotel ke Razorpay se
// khud poocho ki is order ka paisa aaya ya nahi. Aaya ho toh "received". Hotel ko kuch set nahi karna (webhook nahi).
// Ek request ke liye ek minute mein ek hi baar poochte hain (status page har 10 sec khulta hai).
const ASK_GAP_MS = 60_000;
const ASK_TIMEOUT_MS = 5000;
const lastAsked = new Map<string, number>();

export async function settleAdvance(requestId: string, opts: { force?: boolean } = {}) {
  const now = Date.now();
  if (!opts.force && now - (lastAsked.get(requestId) ?? 0) < ASK_GAP_MS) return false;
  if (lastAsked.size > 5000) lastAsked.clear();
  lastAsked.set(requestId, now);
  try {
    const r = await db.bookingRequest.findUnique({
      where: { id: requestId },
      select: { id: true, restaurantId: true, bookingId: true, status: true, advanceStatus: true, advanceAmount: true, razorpayOrderId: true },
    });
    if (!r || r.status !== "ACCEPTED" || !r.bookingId || !r.razorpayOrderId) return false;
    if (r.advanceStatus !== "PENDING" && r.advanceStatus !== "CLAIMED") return false;
    // Abhi sirf preview wale hotels mein (lib/hotel/preview.ts)
    if (!(await hotelPreview(r.restaurantId))) return false;
    const s = await getPaySettings(r.restaurantId);
    // Razorpay band kar diya ho tab bhi — key hai toh pehle diye paise ka pata lagao
    if (!s?.razorpayKeyId || !s.razorpayKeySecretEnc) return false;
    const { keyId, keySecret } = creds(s);
    const client = new Razorpay({ key_id: keyId, key_secret: keySecret });
    const list = await Promise.race([
      client.orders.fetchPayments(r.razorpayOrderId),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), ASK_TIMEOUT_MS)),
    ]);
    const amount = Number(r.advanceAmount);
    // "captured" = paisa hotel ke account mein pakka; rakam bhi wahi ho jo maangi thi
    const paid = list?.items.find((p) => p.status === "captured" && Number(p.amount) === Math.round(amount * 100));
    if (!paid) return false;
    return await markAdvancePaid(r.id, r.bookingId, amount, paid.id);
  } catch (error) {
    // Key badal di / Razorpay band — agli baar dobara; guest ya hotel ka kaam na ruke
    console.error("Advance settle check error:", error instanceof Error ? error.message : error);
    return false;
  }
}

// Hotel ke Razorpay se: is order ka paisa pakka ("captured") aaya? Aaya toh payment id. (Website se "pay karke book" — lib/hotel/instant.ts)
export async function capturedPayment(s: HotelPaySettings, razorpayOrderId: string, amount: number) {
  if (!s.razorpayKeyId || !s.razorpayKeySecretEnc) return null;
  const { keyId, keySecret } = creds(s);
  const client = new Razorpay({ key_id: keyId, key_secret: keySecret });
  const list = await Promise.race([
    client.orders.fetchPayments(razorpayOrderId),
    new Promise<null>((resolve) => setTimeout(() => resolve(null), ASK_TIMEOUT_MS)),
  ]);
  return list?.items.find((p) => p.status === "captured" && Number(p.amount) === Math.round(amount * 100))?.id ?? null;
}

// Ghante wala kaam — pichhle kuch din ke aise advance jinka paisa shayad aa chuka hai par nishaan nahi laga
export async function settlePendingAdvances(untilMs: number) {
  const since = new Date(Date.now() - 7 * 24 * 60 * 60_000);
  const rows = await db.bookingRequest.findMany({
    where: { status: "ACCEPTED", advanceStatus: { in: ["PENDING", "CLAIMED"] }, razorpayOrderId: { not: null }, decidedAt: { gte: since } },
    orderBy: { decidedAt: "desc" },
    take: 200,
    select: { id: true },
  });
  let settled = 0;
  let next = 0;
  const worker = async () => {
    while (next < rows.length && Date.now() < untilMs) {
      if (await settleAdvance(rows[next++].id, { force: true })) settled++;
    }
  };
  await Promise.all(Array.from({ length: 4 }, worker));
  return { checked: next, settled };
}
