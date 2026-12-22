import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { decrypt } from "@/lib/crypto";
import { handlePaymentEvent, verifyWebhookSignature } from "@/lib/payments";
import { siteCheckoutEvent } from "@/lib/site-checkout";

// Owner ke apne Razorpay account ka webhook (RAZORPAY_OWN payments)
// Owner apne Razorpay Dashboard mein ye URL + webhook secret daalta hai (Payments settings page pe dikhta hai)
export async function POST(request: Request, { params }: { params: Promise<{ restaurantId: string }> }) {
  const { restaurantId } = await params; // Next 15: params async hai
  const settings = await db.paymentSettings.findUnique({ where: { restaurantId } });
  if (!settings?.razorpayWebhookSecretEnc) {
    return NextResponse.json({ ok: false, error: "Webhook not configured" }, { status: 404 });
  }

  const raw = await request.text();
  const signature = request.headers.get("x-razorpay-signature") || "";
  if (!verifyWebhookSignature(raw, signature, decrypt(settings.razorpayWebhookSecretEnc))) {
    return NextResponse.json({ ok: false, error: "Invalid signature" }, { status: 400 });
  }

  try {
    const event = JSON.parse(raw);
    await handlePaymentEvent(event, restaurantId); // sirf isi restaurant ke apne Razorpay payments
    // Restaurant ki website ka order / table booking (pehle payment, phir order)
    await siteCheckoutEvent(event, restaurantId);
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Restaurant webhook error:", error);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
