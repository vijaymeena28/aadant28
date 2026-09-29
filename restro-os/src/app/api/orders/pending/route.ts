import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAuth, jsonError } from "@/lib/api";

// GET — Sirf NEW (bina response wale) orders ki IDs — har dashboard page 5 sec mein poll karta hai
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
      select: { id: true },
      orderBy: { createdAt: "asc" },
      take: 100,
    });

    return NextResponse.json({ success: true, data: orders.map((o) => o.id) });
  } catch (error) {
    console.error("Pending orders error:", error);
    return jsonError("Something went wrong", 500);
  }
}
