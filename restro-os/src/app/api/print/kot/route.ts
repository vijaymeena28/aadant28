import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAuth, jsonError } from "@/lib/api";

// GET ?orderId= — KOT ka data Bluetooth printer ke liye (print page jaisa hi)
export async function GET(request: Request) {
  try {
    const auth = await requireAuth("orders");
    if (auth.error) return auth.error;
    const orderId = new URL(request.url).searchParams.get("orderId") || "";
    const order = await db.order.findFirst({
      where: { id: orderId, restaurantId: auth.ctx.restaurantId },
      include: { kot: true, session: { select: { customer: { select: { name: true } } } } },
    });
    if (!order?.kot) return jsonError("No KOT for this order yet", 404);
    const k = order.kot;
    return NextResponse.json({
      success: true,
      data: {
        kotNumber: k.kotNumber,
        orderNumber: order.orderNumber,
        tableLabel: k.tableLabel,
        time: k.createdAt.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", timeStyle: "short", dateStyle: "short" }),
        customerName: order.session.customer?.name ?? null,
        instructions: k.instructions,
        items: k.items,
      },
    });
  } catch (error) {
    console.error("KOT data error:", error);
    return jsonError("Something went wrong", 500);
  }
}
