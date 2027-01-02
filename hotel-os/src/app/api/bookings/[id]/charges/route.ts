import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { jsonError, requireAuth } from "@/lib/api";
import { DAY_LOCK_MSG, dayLocked } from "@/lib/hotel/day-lock";

type Params = { params: Promise<{ id: string }> };

// Ruke hue guest ka extra kharcha — room service, laundry, minibar (final amount)
// Advanced billing: amenityId (list se, rate / SAC / GST wahin se) ya apna SAC + GST %
const schema = z.object({
  description: z.string().trim().max(80).optional(),
  amount: z.coerce.number().positive("Amount must be more than 0").max(500000).optional(),
  amenityId: z.string().max(60).optional(),
  qty: z.coerce.number().int().min(1).max(100).default(1),
  sacCode: z.string().trim().regex(/^\d{4,8}$/, "SAC code must be 4 to 8 digits").optional().or(z.literal("")),
  gstPercent: z.coerce.number().min(0).max(28).optional(),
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

    const d = parsed.data;
    const hotel = await db.restaurant.findUnique({ where: { id: ctx.restaurantId }, select: { advancedBilling: true } });
    let data: { description: string; amount: number; sacCode?: string | null; gstPercent?: number | null };
    if (d.amenityId) {
      if (!hotel?.advancedBilling) return jsonError("Amenities are not turned on for this hotel", 400);
      const a = await db.hotelAmenity.findFirst({ where: { id: d.amenityId, outletId: ctx.outletId, isActive: true } });
      if (!a) return jsonError("Amenity not found", 404);
      // Rate staff badal sake (jaise restaurant ka bill) — khaali ho toh list wala rate × qty
      const amount = d.amount ?? Math.round(Number(a.price) * d.qty * 100) / 100;
      if (!(amount > 0)) return jsonError("Amount must be more than 0", 400);
      data = { description: `${a.name}${d.qty > 1 ? ` × ${d.qty}` : ""}`.slice(0, 80), amount, sacCode: a.sacCode, gstPercent: Number(a.gstPercent) };
    } else {
      if (!d.description) return jsonError("What is this charge for?", 400);
      if (!d.amount) return jsonError("Amount must be more than 0", 400);
      data = { description: d.description, amount: d.amount };
      if (hotel?.advancedBilling) {
        data.sacCode = d.sacCode || null;
        data.gstPercent = d.gstPercent ?? null;
      }
    }
    const charge = await db.bookingCharge.create({ data: { bookingId: b.id, ...data, createdById: ctx.userId } });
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
