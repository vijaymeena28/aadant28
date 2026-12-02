import Razorpay from "razorpay";
import { createHmac, timingSafeEqual } from "crypto";

// AADANT28 ke apne Razorpay account se hotel plan (subscription) ka payment.
// Payment ka webhook restro-os mein hai — wahi dono product ke plan ACTIVE karta hai (ek hi database).

export function platformReady() {
  return !!(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);
}

export function platformClient() {
  return new Razorpay({
    key_id: process.env.RAZORPAY_KEY_ID!,
    key_secret: process.env.RAZORPAY_KEY_SECRET!,
  });
}

// Checkout ke baad signature check
export function verifyPlatformCheckout(razorpayOrderId: string, razorpayPaymentId: string, signature: string) {
  const secret = process.env.RAZORPAY_KEY_SECRET;
  if (!secret) return false; // secret na ho toh koi signature sahi nahi — khaali key se bana signature koi bhi bana sakta hai
  const expected = createHmac("sha256", secret)
    .update(`${razorpayOrderId}|${razorpayPaymentId}`)
    .digest("hex");
  const ab = Buffer.from(expected);
  const bb = Buffer.from(signature || "");
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}
