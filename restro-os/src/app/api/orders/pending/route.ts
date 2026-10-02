import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAuth, jsonError } from "@/lib/api";
import { canAccess } from "@/lib/permissions";

// GET — Bina response wale orders — har dashboard page 5 sec mein poll karta hai.
// data = IDs (ghanti ke liye), orders = chhoti details (naye order ka popup: table, items, payment ka tareeka)
export async function GET() {
  try {
    const auth = await requireAuth("orders");
    if (auth.error) return auth.error;
    const { ctx } = auth;

    const since = new Date(Date.now() - 12 * 60 * 60 * 1000);
    const orders = await db.order.findMany({
      where: {
        restaurantId: ctx.restaurantId,
        createdAt: { gte: since },
        OR: [
          { status: "NEW" },
          // UPI: customer ne paid bataya — owner ko verify karna hai
          { status: "AWAITING_PAYMENT", payment: { status: "CLAIMED" } },
        ],
      },
      select: {
        id: true,
        orderNumber: true,
        status: true,
        total: true,
        paymentMode: true,
        paidOnline: true,
        createdAt: true,
        items: { select: { itemName: true, quantity: true } },
        session: { select: { table: { select: { label: true } }, customer: { select: { name: true } } } },
        // Pehli history row — changedBy ho toh staff ne New Order screen se banaya (popup nahi)
        statusHistory: { orderBy: { changedAt: "asc" }, take: 1, select: { changedBy: true } },
      },
      orderBy: { createdAt: "asc" },
      take: 100,
    });

    return NextResponse.json({
      success: true,
      data: orders.map((o) => o.id),
      canConfirm: canAccess(ctx.role, "billing"),
      orders: orders.map((o) => ({
        id: o.id,
        orderNumber: o.orderNumber,
        status: o.status,
        total: Number(o.total),
        paymentMode: o.paymentMode,
        paidOnline: o.paidOnline,
        createdAt: o.createdAt,
        tableLabel: o.session.table.label,
        customerName: o.session.customer?.name ?? null,
        items: o.items.map((i) => ({ name: i.itemName, quantity: i.quantity })),
        byStaff: !!o.statusHistory[0]?.changedBy,
      })),
    });
  } catch (error) {
    console.error("Pending orders error:", error);
    return jsonError("Something went wrong", 500);
  }
}
