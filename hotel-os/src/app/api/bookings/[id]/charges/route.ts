import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { jsonError, requireAuth } from "@/lib/api";
import { DAY_LOCK_MSG, dayLocked } from "@/lib/hotel/day-lock";

type Params = { params: Promise<{ id: string }> };

// Ruke hue guest ka extra kharcha — room service, laundry, minibar (final amount)
const schema = z.object({
  description: z.string().trim().min(1, "What is this charge for?").max(80),
  amount: z.coerce.number().positive("Amount must be more than 0").max(500000),
});

async function inHouseBooking(id: string, outletId: string) {
  return db.booking.findFirst({ where: { id, outletId }, select: { id: true, status: true } });
}

export async function POST(request: Request, { params }: Params) {
  try {
    const auth = await requireAuth("frontdesk");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const { id } = await params;

    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError(parsed.error.issues[0]?.message || "Invalid details", 400);

    const b = await inHouseBooking(id, ctx.outletId);
    if (!b) return jsonError("Booking not found", 404);
    if (b.status !== "CHECKED_IN") return jsonError("Charges can be added only while the guest is checked in", 400);

    const charge = await db.bookingCharge.create({
      data: { bookingId: b.id, description: parsed.data.description, amount: parsed.data.amount, createdById: ctx.userId },
    });
    return NextResponse.json({ success: true, data: { id: charge.id } });
  } catch (error) {
    console.error("Add charge error:", error);
    return jsonError("Something went wrong", 500);
  }
}

export async function DELETE(request: Request, { params }: Params) {
  try {
    const auth = await requireAuth("frontdesk");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const { id } = await params;

    const chargeId = new URL(request.url).searchParams.get("chargeId") || "";
    const b = await inHouseBooking(id, ctx.outletId);
    if (!b) return jsonError("Booking not found", 404);
    if (b.status !== "CHECKED_IN") return jsonError("The bill is closed. Charges cannot be removed now.", 400);

    const c = await db.bookingCharge.findFirst({ where: { id: chargeId, bookingId: b.id }, select: { id: true, createdAt: true } });
    if (!c) return jsonError("Charge not found", 404);
    if (dayLocked(c.createdAt, ctx.role)) return jsonError(DAY_LOCK_MSG, 403);
    await db.bookingCharge.delete({ where: { id: c.id } });
    await db.auditLog.create({
      data: { userId: ctx.userId, restaurantId: ctx.restaurantId, action: "BOOKING_CHARGE_DELETE", entity: "Booking", entityId: b.id },
    });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Delete charge error:", error);
    return jsonError("Something went wrong", 500);
  }
}
