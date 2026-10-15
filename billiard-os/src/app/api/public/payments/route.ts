import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { rateLimit, clientIp } from "@/lib/rate-limit";
import { notifyRestaurant } from "@/lib/push";
import { afterResponse } from "@/lib/after-response";
import {
  cancelUnpaidOrder,
  getPaymentSettings,
  markOrderPaid,
  verifyCheckoutSignature,
} from "@/lib/payments";

const schema = z.discriminatedUnion("action", [
  // UPI: customer ne apne UPI app se pay kar diya — owner apne bank/UPI app mein dekh ke confirm karega
  z.object({ action: z.literal("claim"), orderId: z.string().min(1), tableQrId: z.string().min(1) }),
  // Razorpay checkout ke baad signature verify
  z.object({
    action: z.literal("verify"),
    orderId: z.string().min(1),
    tableQrId: z.string().min(1),
    razorpay_order_id: z.string().min(1),
    razorpay_payment_id: z.string().min(1),
    razorpay_signature: z.string().min(1),
  }),
  // Customer ne payment chhod diya
  z.object({ action: z.literal("cancel"), orderId: z.string().min(1), tableQrId: z.string().min(1) }),
]);

export async function POST(request: Request) {
  try {
    if (!(await rateLimit(`pay:${clientIp(request)}`, 30, 60_000))) {
      return NextResponse.json({ success: false, error: "Too many requests. Please wait a moment." }, { status: 429 });
    }

    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ success: false, error: "Invalid request" }, { status: 400 });
    }
    const body = parsed.data;

    // Order isi table ka hona chahiye — koi aur order ID guess karke kuch na kar sake
    const order = await db.order.findFirst({
      where: { id: body.orderId, session: { table: { qrCodeId: body.tableQrId } } },
      include: { payment: true, session: { select: { table: { select: { label: true } } } } },
    });
    if (!order || !order.payment) {
      return NextResponse.json({ success: false, error: "Order not found" }, { status: 404 });
    }
    const payment = order.payment;

    if (body.action === "claim") {
      if (order.paymentMode !== "UPI_DIRECT") {
        return NextResponse.json({ success: false, error: "Invalid request" }, { status: 400 });
      }
      if (order.status !== "AWAITING_PAYMENT" || payment.status !== "CREATED") {
        return NextResponse.json({ success: true, data: { status: order.status } });
      }

      await db.onlinePayment.update({
        where: { id: payment.id },
        data: { status: "CLAIMED", claimedAt: new Date() },
      });

      // Push response ke baad — customer ko wait na karna pade
      afterResponse(() =>
        notifyRestaurant(order.restaurantId, {
          title: `New order #${order.orderNumber} · Table ${order.session.table.label} · UPI — verify payment`,
          body: `Order #${order.orderNumber} • ₹${Number(order.total).toFixed(0)} — check your UPI app and confirm.`,
          url: "/billiard/dashboard/orders",
          tag: `pay-${order.id}`,
        }).catch((err) => console.error("Claim push error:", err))
      );

      return NextResponse.json({ success: true, data: { status: "AWAITING_PAYMENT", paymentStatus: "CLAIMED" } });
    }

    if (body.action === "verify") {
      if (
        (order.paymentMode !== "RAZORPAY_OWN" && order.paymentMode !== "RAZORPAY_PLATFORM") ||
        payment.razorpayOrderId !== body.razorpay_order_id
      ) {
        return NextResponse.json({ success: false, error: "Invalid payment" }, { status: 400 });
      }

      const settings = await getPaymentSettings(order.restaurantId);
      const valid = verifyCheckoutSignature(
        order.paymentMode,
        settings,
        body.razorpay_order_id,
        body.razorpay_payment_id,
        body.razorpay_signature
      );
      // Galat signature pe state mat badlo — koi bhi order/table id se payment FAILED na kar sake
      if (!valid) {
        return NextResponse.json({ success: false, error: "Payment verification failed" }, { status: 400 });
      }

      await markOrderPaid({ orderId: order.id, razorpayPaymentId: body.razorpay_payment_id });
      return NextResponse.json({ success: true, data: { status: "NEW", paymentStatus: "PAID" } });
    }

    // cancel — UPI claim ke baad customer cancel nahi kar sakta (owner ko paisa mil chuka ho sakta hai)
    if (payment.status === "CLAIMED" || payment.status === "PAID") {
      return NextResponse.json(
        { success: false, error: "Payment is already being processed. Please ask the staff for help." },
        { status: 400 }
      );
    }
    await cancelUnpaidOrder(order.id);
    return NextResponse.json({ success: true, data: { status: "CANCELLED" } });
  } catch (error) {
    console.error("Public payment error:", error);
    return NextResponse.json({ success: false, error: "Something went wrong" }, { status: 500 });
  }
}
