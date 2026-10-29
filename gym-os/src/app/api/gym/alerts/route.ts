import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAuth, jsonError } from "@/lib/api";
import { canAccess } from "@/lib/permissions";

// Sidebar badge — QR se aaye UPI payments jo abhi pakke nahi hue + naye bando ki join requests
export async function GET() {
  try {
    const auth = await requireAuth("members");
    if (auth.error) return NextResponse.json({ success: true, data: { pendingPayments: 0, joinRequests: 0 } });
    const { ctx } = auth;
    const [pendingPayments, joinRequests] = await Promise.all([
      canAccess(ctx.role, "billing", ctx.access) ? db.gymPayment.count({ where: { outletId: ctx.outletId, status: "PENDING" } }) : 0,
      db.gymJoinRequest.count({ where: { outletId: ctx.outletId, status: "PENDING" } }),
    ]);
    return NextResponse.json({ success: true, data: { pendingPayments, joinRequests } });
  } catch (error) {
    console.error("Gym alerts error:", error);
    return jsonError("Something went wrong", 500);
  }
}
