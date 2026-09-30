import { NextResponse } from "next/server";
import { Prisma, OrderStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { requireAuth, jsonError } from "@/lib/api";
import { startOfToday } from "@/lib/time";
import { onOrderCancelled } from "@/lib/inventory";

const ORDER_STATUSES: OrderStatus[] = ["AWAITING_PAYMENT", "NEW", "ACCEPTED", "PREPARING", "READY", "COMPLETED", "CANCELLED"];

// Kaunsa status kahan ja sakta hai — COMPLETED/CANCELLED final hain
const NEXT_ALLOWED: Record<OrderStatus, OrderStatus[]> = {
  AWAITING_PAYMENT: [], // payment confirm/cancel /api/payments se hota hai
  NEW: ["ACCEPTED", "PREPARING", "CANCELLED"],
  ACCEPTED: ["PREPARING", "READY", "CANCELLED"],
  PREPARING: ["READY", "CANCELLED"],
  READY: ["COMPLETED", "CANCELLED"],
  COMPLETED: [],
  CANCELLED: [],
};

// Cancel se paise ka hisaab badalta hai — kitchen/waiter nahi kar sakte
const CAN_CANCEL = ["OWNER", "MANAGER", "CASHIER"];

// GET — Restaurant ke orders lao
export async function GET(request: Request) {
  try {
    const auth = await requireAuth("orders");
    if (auth.error) return auth.error;
    const { ctx } = auth;

    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status");
    const today = searchParams.get("today");

    const where: Prisma.OrderWhereInput = { restaurantId: ctx.restaurantId };

    if (status && ORDER_STATUSES.includes(status as OrderStatus)) {
      where.status = status as OrderStatus;
    } else {
      // Jinka payment abhi baaki hai wo kitchen/staff list mein nahi — /api/payments mein dikhte hain
      where.status = { not: "AWAITING_PAYMENT" };
    }

    if (today === "true") {
      where.createdAt = { gte: startOfToday() };
    }

    // Polling: pehle sasta check — kuch badla nahi toh poori list (items, addons...) DB se mat lao
    const stats = await db.order.aggregate({ where, _count: { _all: true }, _max: { updatedAt: true } });
    const version = `${stats._count._all}:${stats._max.updatedAt?.getTime() ?? 0}`;
    if (searchParams.get("v") === version) {
      return NextResponse.json({ success: true, unchanged: true, version });
    }

    const orders = await db.order.findMany({
      where,
      include: {
        items: { include: { addons: true } },
        kot: { select: { kotNumber: true } },
        session: {
          include: {
            table: { select: { label: true } },
            customer: { select: { name: true, phone: true } },
          },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 200,
    });

    const formatted = orders.map((order) => ({
      id: order.id,
      orderNumber: order.orderNumber,
      kotNumber: order.kot?.kotNumber ?? null,
      status: order.status,
      roundNumber: order.roundNumber,
      paymentMode: order.paymentMode,
      paidOnline: order.paidOnline,
      sessionId: order.sessionId,
      tableLabel: order.session.table.label,
      customerName: order.session.customer?.name || null,
      customerPhone: order.session.customer?.phone || null,
      specialInstruction: order.specialInstruction,
      subtotal: Number(order.subtotal),
      tax: Number(order.tax),
      total: Number(order.total),
      createdAt: order.createdAt,
      items: order.items.map((item) => ({
        name: item.itemName,
        variant: item.variantName,
        quantity: item.quantity,
        price: Number(item.totalPrice),
        instruction: item.specialInstruction,
        addons: item.addons.map((a) => a.addonName),
      })),
    }));

    return NextResponse.json({ success: true, data: formatted, version });
  } catch (error) {
    console.error("Get orders error:", error);
    return jsonError("Something went wrong", 500);
  }
}

// PATCH — Order status update karo
export async function PATCH(request: Request) {
  try {
    const auth = await requireAuth("orders");
    if (auth.error) return auth.error;
    const { ctx } = auth;

    const body = await request.json();
    const { orderId, status } = body as { orderId?: string; status?: OrderStatus };

    if (!orderId || !status || !ORDER_STATUSES.includes(status)) {
      return jsonError("Order ID and a valid status are required", 400);
    }

    if (status === "CANCELLED" && !CAN_CANCEL.includes(ctx.role)) {
      return jsonError("You do not have permission to cancel orders", 403);
    }

    // Verify order belongs to restaurant
    const order = await db.order.findFirst({
      where: { id: orderId, restaurantId: ctx.restaurantId },
      include: { session: { select: { status: true } } },
    });

    if (!order) return jsonError("Order not found", 404);

    if (!NEXT_ALLOWED[order.status].includes(status)) {
      return jsonError(`Order cannot move from ${order.status} to ${status}`, 400);
    }

    if (status === "CANCELLED" && order.session.status !== "ACTIVE") {
      return jsonError("The bill has already been settled — this order can no longer be cancelled", 400);
    }

    // Session yahan close NAHI hota — table ka bill settle karne pe (Billing) hota hai.
    // Warna customer ka doosra round nayi session mein chala jaata tha.
    const updated = await db.$transaction(async (tx) => {
      // Optimistic check — do staff ek saath click karein toh double update na ho
      const res = await tx.order.updateMany({
        where: { id: orderId, status: order.status },
        data: { status },
      });
      if (res.count === 0) return null;

      await tx.orderStatusHistory.create({
        data: {
          orderId,
          fromStatus: order.status,
          toStatus: status,
          changedBy: ctx.userId,
        },
      });

      if (status === "PREPARING") {
        await tx.kOT.updateMany({ where: { orderId }, data: { status: "PREPARING" } });
      } else if (status === "READY" || status === "COMPLETED" || status === "CANCELLED") {
        await tx.kOT.updateMany({ where: { orderId }, data: { status: "COMPLETED" } });
      }

      // Cancel — recipe se ghata maal wapas
      if (status === "CANCELLED") await onOrderCancelled(tx, ctx.restaurantId, orderId, ctx.userId);

      // Cancel hua toh customer ka spend/order count wapas ghatao
      if (status === "CANCELLED" && order.customerId) {
        await tx.customer.update({
          where: { id: order.customerId },
          data: {
            totalOrders: { decrement: 1 },
            totalSpend: { decrement: order.total },
          },
        });
      }

      return tx.order.findUnique({ where: { id: orderId } });
    });

    if (!updated) {
      return jsonError("This order was updated by someone else. Please refresh.", 409);
    }

    return NextResponse.json({ success: true, data: updated });
  } catch (error) {
    console.error("Update order error:", error);
    return jsonError("Something went wrong", 500);
  }
}
