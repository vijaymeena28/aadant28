import { NextResponse } from "next/server";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { jsonError, requireAuth } from "@/lib/api";
import { HotelError } from "@/lib/hotel";
import { canGiveDiscount } from "@/lib/hotel/discount";

// approve / reject — owner ya ijazat wala. withdraw — maangne wala khud wapas le (check-out bina discount)
const schema = z.object({ action: z.enum(["approve", "reject", "withdraw"]) });

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireAuth("frontdesk");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const { id } = await params;
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError("Invalid action", 400);
    const action = parsed.data.action;
    const approver = await canGiveDiscount(ctx);
    if (action !== "withdraw" && !approver) return jsonError("Only the owner or allowed staff can approve discounts", 403);

    const message = await db.$transaction(async (tx) => {
      const r = await tx.discountRequest.findFirst({ where: { id, outletId: ctx.outletId } });
      if (!r) throw new HotelError("Request not found", 404);
      if (r.status !== "PENDING") throw new HotelError("This request was already decided");

      if (action === "withdraw") {
        if (r.requestedById !== ctx.userId && !approver) throw new HotelError("Only the person who asked can withdraw it", 403);
        await tx.discountRequest.delete({ where: { id: r.id } });
        return "Request withdrawn";
      }
      if (action === "reject") {
        await tx.discountRequest.update({ where: { id: r.id }, data: { status: "REJECTED", decidedById: ctx.userId, decidedAt: new Date() } });
        return "Discount rejected";
      }

      const b = await tx.booking.findUnique({ where: { id: r.bookingId }, select: { status: true } });
      if (b?.status !== "RESERVED" && b?.status !== "CHECKED_IN") throw new HotelError("This booking is closed. The discount cannot be added now.");
      await tx.booking.update({ where: { id: r.bookingId }, data: r.kind === "RATE" ? { ratePerNight: r.amount, nightRates: Prisma.DbNull } : { discount: r.amount } });
      await tx.discountRequest.update({ where: { id: r.id }, data: { status: "APPROVED", decidedById: ctx.userId, decidedAt: new Date() } });
      return "Discount approved and added to the bill";
    });

    await db.auditLog.create({
      data: { userId: ctx.userId, restaurantId: ctx.restaurantId, action: `DISCOUNT_${action.toUpperCase()}`, entity: "DiscountRequest", entityId: id },
    });
    return NextResponse.json({ success: true, data: { message } });
  } catch (error) {
    if (error instanceof HotelError) return jsonError(error.message, error.status);
    console.error("Discount decision error:", error);
    return jsonError("Something went wrong", 500);
  }
}
