import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { handlePaymentEvent, verifyWebhookSignature } from "@/lib/payments";
import { siteCheckoutEvent } from "@/lib/site-checkout";
import { refreshLinkedAccountStatus } from "@/lib/linked-account";
import { activateSubscriptionByOrder } from "@/lib/subscription-payments";
import { markQrOrderPaid } from "@/lib/qr-orders";

// AADANT28 ke Razorpay account ka webhook (RAZORPAY_PLATFORM payments + linked account status)
// Razorpay Dashboard → Webhooks → URL: <APP_URL>/api/webhooks/razorpay
// Events: payment.captured, order.paid, product.route.activated, product.route.needs_clarification,
//         product.route.under_review, account.suspended
export async function POST(request: Request) {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret) {
    // console.error = admin ko alert email (lib/alert.ts)
    console.error("Platform webhook: RAZORPAY_WEBHOOK_SECRET is not set, so paid plans and QR orders are not switched on from the webhook");
    return NextResponse.json({ ok: false }, { status: 500 });
  }

  const raw = await request.text();
  const signature = request.headers.get("x-razorpay-signature") || "";
  if (!verifyWebhookSignature(raw, signature, secret)) {
    // Galat secret (Razorpay aur Vercel mein alag) ya koi nakli request — dono mein admin ko pata chale
    console.error("Platform webhook: signature did not match (check RAZORPAY_WEBHOOK_SECRET in Razorpay and Vercel)");
    return NextResponse.json({ ok: false, error: "Invalid signature" }, { status: 400 });
  }

  try {
    const event = JSON.parse(raw);
    await handlePaymentEvent(event, null); // null = platform webhook: sirf RAZORPAY_PLATFORM payments
    // Restaurant ki website ka order / table booking (pehle payment, phir order)
    await siteCheckoutEvent(event, null);

    // AADANT28 subscription payment — sirf isi (platform) webhook se, restaurant ke webhook se nahi
    if (event.event === "payment.captured" || event.event === "order.paid") {
      const payment = event.payload?.payment?.entity;
      const orderId = payment?.order_id || event.payload?.order?.entity?.id;
      if (payment?.id && orderId) {
        await activateSubscriptionByOrder(orderId, payment.id);
        await markQrOrderPaid(orderId, payment.id); // printed QR order
      }
    }

    // Linked account ka status badla
    const accountId: string | undefined = event.account_id;
    if (accountId && /^(product\.route\.|account\.)/.test(event.event || "")) {
      const settings = await db.paymentSettings.findFirst({ where: { linkedAccountId: accountId } });
      if (settings) await refreshLinkedAccountStatus(settings.restaurantId);
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Platform webhook error:", error);
    // 500 pe Razorpay retry karega
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
