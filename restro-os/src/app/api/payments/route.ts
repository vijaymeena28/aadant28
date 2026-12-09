import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireAuth, jsonError } from "@/lib/api";
import { canAccess } from "@/lib/permissions";
import { cancelUnpaidOrder, markOrderPaid } from "@/lib/payments";

// GET — UPI payments jo customer ne "paid" bataye, owner ko verify karne hain
export async function GET() {
  try {
    const auth = await requireAuth("orders");
    if (auth.error) return auth.error;
    const { ctx } = auth;

    const pending = await db.onlinePayment.findMany({
      where: {
        restaurantId: ctx.restaurantId,
        status: "CLAIMED",
        order: { status: "AWAITING_PAYMENT", outletId: ctx.outletId },
      },
      include: {
        order: {
          include: {
            items: { select: { itemName: true, variantName: true, quantity: true } },
            session: {
              include: {
                table: { select: { label: true } },
                customer: { select: { name: true, phone: true } },
              },
            },
          },
        },
      },
      orderBy: { claimedAt: "asc" },
    });

    return NextResponse.json({
      success: true,
      data: {
        canConfirm: canAccess(ctx.role, "billing"),
        payments: pending.map((p) => ({
          orderId: p.orderId,
          orderNumber: p.order.orderNumber,
          tableLabel: p.order.session.table.label,
          customerName: p.order.session.customer?.name || null,
          customerPhone: p.order.session.customer?.phone || null,
          amount: Number(p.amount),
          claimedAt: p.claimedAt,
          items: p.order.items.map((i) => ({ name: i.itemName, variant: i.variantName, quantity: i.quantity })),
        })),
      },
    });
  } catch (error) {
    console.error("Get payments error:", error);
    return jsonError("Something went wrong", 500);
  }
}

const confirmSchema = z.object({
  orderId: z.string().min(1),
  received: z.boolean(),
});

// POST — Owner/cashier ne apne UPI app mein paisa dekha: received → order kitchen mein, warna cancel
export async function POST(request: Request) {
  try {
    const auth = await requireAuth("billing");
    if (auth.error) return auth.error;
    const { ctx } = auth;

    const parsed = confirmSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError("Invalid request", 400);
    const { orderId, received } = parsed.data;

    const payment = await db.onlinePayment.findFirst({
      // Branch se bandha staff sirf apni branch ka payment pakka kare
      where: { orderId, restaurantId: ctx.restaurantId, mode: "UPI_DIRECT", ...(ctx.outletLocked ? { order: { outletId: ctx.outletId } } : {}) },
    });
    if (!payment) return jsonError("Payment not found", 404);
    if (payment.status === "PAID") return jsonError("This payment has already been confirmed", 409);

    if (received) {
      await markOrderPaid({ orderId, confirmedBy: ctx.userId });
    } else {
      await cancelUnpaidOrder(orderId, ctx.userId);
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Confirm payment error:", error);
    return jsonError("Something went wrong", 500);
  }
}
