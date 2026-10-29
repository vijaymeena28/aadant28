import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAuth, jsonError } from "@/lib/api";

// Sidebar badge — QR se aaye UPI payments jo abhi pakke nahi hue
export async function GET() {
  try {
    const auth = await requireAuth("billing");
    if (auth.error) return NextResponse.json({ success: true, data: { pendingPayments: 0 } });
    const pendingPayments = await db.gymPayment.count({ where: { outletId: auth.ctx.outletId, status: "PENDING" } });
    return NextResponse.json({ success: true, data: { pendingPayments } });
  } catch (error) {
    console.error("Gym alerts error:", error);
    return jsonError("Something went wrong", 500);
  }
}
