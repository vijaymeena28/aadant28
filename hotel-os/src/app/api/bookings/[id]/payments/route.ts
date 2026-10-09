import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { jsonError, requireAuth } from "@/lib/api";
import { PAY_METHODS } from "@/lib/hotel";
import { DAY_LOCK_MSG, dayLocked } from "@/lib/hotel/day-lock";

type Params = { params: Promise<{ id: string }> };

// Advance / beech mein / check-out ke baad baaki paisa. refund = guest ko wapas diya (minus mein judta hai)
const schema = z.object({
  amount: z.coerce.number().positive("Amount must be more than 0").max(5000000),
  method: z.enum(PAY_METHODS),
  note: z.string().trim().max(100).optional(),
  refund: z.boolean().default(false),
});

export async function POST(request: Request, { params }: Params) {
  try {
    const auth = await requireAuth("frontdesk");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const { id } = await params;

    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError(parsed.error.issues[0]?.message || "Invalid details", 400);
    const d = parsed.data;

    const b = await db.booking.findFirst({ where: { id, outletId: ctx.outletId }, select: { id: true, status: true } });
    if (!b) return jsonError("Booking not found", 404);
    // Check-out ke baad bhi baaki paisa liya ja sakta hai; cancel/no-show pe sirf refund
    if ((b.status === "CANCELLED" || b.status === "NO_SHOW") && !d.refund) {
      return jsonError("This booking is cancelled. You can only record a refund.", 400);
    }

    const p = await db.bookingPayment.create({
      data: {
        bookingId: b.id,
        amount: d.refund ? -d.amount : d.amount,
        method: d.method,
        note: d.note || (d.refund ? "Refund" : null),
        createdById: ctx.userId,
      },
    });
    return NextResponse.json({ success: true, data: { id: p.id } });
  } catch (error) {
    console.error("Add booking payment error:", error);
    return jsonError("Something went wrong", 500);
  }
}

// Galat entry hatao — sirf owner/manager, aur bill band hone se pehle
export async function DELETE(request: Request, { params }: Params) {
  try {
    const auth = await requireAuth("frontdesk");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const { id } = await params;
    if (ctx.role !== "OWNER" && ctx.role !== "MANAGER") return jsonError("Only the owner or manager can remove a payment", 403);

    const paymentId = new URL(request.url).searchParams.get("paymentId") || "";
    const b = await db.booking.findFirst({ where: { id, outletId: ctx.outletId }, select: { id: true, status: true } });
    if (!b) return jsonError("Booking not found", 404);
    if (b.status === "CHECKED_OUT") return jsonError("The bill is closed. Payments cannot be removed now.", 400);

    const p = await db.bookingPayment.findFirst({ where: { id: paymentId, bookingId: b.id }, select: { id: true, createdAt: true } });
    if (!p) return jsonError("Payment not found", 404);
    if (dayLocked(p.createdAt, ctx.role)) return jsonError(DAY_LOCK_MSG, 403);
    await db.bookingPayment.delete({ where: { id: p.id } });
    await db.auditLog.create({
      data: { userId: ctx.userId, restaurantId: ctx.restaurantId, action: "BOOKING_PAYMENT_DELETE", entity: "Booking", entityId: b.id },
    });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Delete booking payment error:", error);
    return jsonError("Something went wrong", 500);
  }
}
