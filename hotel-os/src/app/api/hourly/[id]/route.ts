import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { jsonError, requireAuth } from "@/lib/api";
import { nextSeq } from "@/lib/counter";
import { HotelError, ID_TYPES, PAY_METHODS, lockRoom, money } from "@/lib/hotel";
import { canGiveDiscount } from "@/lib/hotel/discount";
import { TAX_SELECT, readTax, roomTax } from "@/lib/hotel/tax";
import { hourlySetting } from "@/lib/hotel/hourly";
import { hourlyBusy } from "@/lib/hotel/hourly-clash";
import { checkoutCharge, durLabel, hoursLabel, istTime, slabFor } from "@/lib/hotel/hourly-calc";

// Ghante wale stay pe kaam — check-in, check-out (bill), paisa, ghante badlo, cancel
const bodySchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("checkin"),
    guest: z.object({ idType: z.enum(ID_TYPES), idNumber: z.string().trim().min(1, "Please enter the ID number").max(40), address: z.string().trim().max(300).optional() }).optional(),
  }),
  z.object({
    action: z.literal("checkout"),
    discount: z.coerce.number().min(0).max(500000).default(0),
    payment: z.object({ amount: z.coerce.number().min(0).max(5000000), method: z.enum(PAY_METHODS) }).optional(),
    allowDue: z.boolean().default(false),
  }),
  z.object({ action: z.literal("pay"), amount: z.coerce.number().positive("Enter the amount").max(5000000), method: z.enum(PAY_METHODS) }),
  z.object({ action: z.literal("extend"), hours: z.coerce.number().int().min(1, "At least 1 hour").max(24, "At most 24 hours"), rate: z.coerce.number().min(0).max(500000).optional() }),
  z.object({ action: z.literal("cancel"), reason: z.string().trim().max(200).optional() }),
]);

const discountNotAllowed = "Only the owner, or staff allowed to give discounts, can do this.";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireAuth("frontdesk");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const { id } = await params;

    const parsed = bodySchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError(parsed.error.issues[0]?.message || "Invalid details", 400);
    const body = parsed.data;

    const found = await db.hourlyStay.findFirst({ where: { id, outletId: ctx.outletId }, select: { roomId: true } });
    if (!found) return jsonError("Hourly stay not found", 404);

    const result = await db.$transaction(async (tx) => {
      await lockRoom(tx, found.roomId);
      const s = await tx.hourlyStay.findFirst({ where: { id, outletId: ctx.outletId }, include: { payments: true } });
      if (!s) throw new HotelError("Hourly stay not found", 404);
      const room = await tx.room.findUnique({ where: { id: s.roomId }, select: { id: true, number: true, status: true } });
      if (!room) throw new HotelError("Room not found", 404);
      const now = new Date();

      switch (body.action) {
        case "checkin": {
          if (s.status !== "RESERVED") throw new HotelError("Only a reserved hourly stay can be checked in");
          if (s.startAt.getTime() - now.getTime() > 2 * 3600_000) throw new HotelError(`This stay starts at ${istTime(s.startAt)}. You can check in up to 2 hours early.`);
          if (s.endAt <= now) throw new HotelError(`The booked time ended at ${istTime(s.endAt)}. Change the hours first, or cancel this stay.`);
          if (room.status !== "AVAILABLE") {
            throw new HotelError(
              room.status === "CLEANING"
                ? `Room ${room.number} is not cleaned yet. Mark it ready in Housekeeping first.`
                : `Room ${room.number} is ${room.status.toLowerCase()} right now`
            );
          }
          const guest = await tx.guest.findUnique({ where: { id: s.guestId }, select: { idType: true, idNumber: true } });
          const g = body.guest;
          if (!(g?.idNumber || guest?.idNumber)) throw new HotelError("Please enter the guest's ID proof to check in");
          if (g) await tx.guest.update({ where: { id: s.guestId }, data: { idType: g.idType, idNumber: g.idNumber, ...(g.address ? { address: g.address } : {}) } });
          // Jaldi aaya — abhi se booked jaane ke samay tak room khaali ho
          const busy = await hourlyBusy(tx, { restaurantId: ctx.restaurantId, roomIds: [room.id], start: now < s.startAt ? now : s.startAt, end: s.endAt, excludeStayId: s.id, now });
          const why = busy.get(room.id);
          if (why) throw new HotelError(`Room ${room.number} is not free: ${why}`, 409);
          await tx.hourlyStay.update({ where: { id: s.id }, data: { status: "CHECKED_IN", checkedInAt: now } });
          await tx.room.update({ where: { id: room.id }, data: { status: "OCCUPIED", statusUpdatedAt: now } });
          return { message: `Checked in to room ${room.number} · out by ${istTime(s.endAt)}` };
        }

        case "checkout": {
          if (s.status !== "CHECKED_IN") throw new HotelError("Only a checked-in guest can be checked out");
          const [setting, type, hotel] = await Promise.all([
            hourlySetting(ctx.outletId, tx),
            tx.roomType.findUnique({ where: { id: s.roomTypeId }, select: { baseRate: true } }),
            tx.restaurant.findUnique({ where: { id: ctx.restaurantId }, select: TAX_SELECT }),
          ]);
          const stayed = Math.max(0, Math.round((now.getTime() - (s.checkedInAt ?? s.startAt).getTime()) / 60_000));
          const charge = checkoutCharge({ hours: s.hours, rate: Number(s.rate), roomTypeId: s.roomTypeId }, Number(type?.baseRate ?? 0), stayed, setting.graceMinutes, setting.rates);
          if (body.discount > 0 && !(await canGiveDiscount(ctx, tx))) throw new HotelError(`Discount: ${discountNotAllowed}`, 403);
          const discount = money(Math.min(body.discount, charge.rate));
          const tax = roomTax(money(charge.rate - discount), 1, readTax(hotel));

          if (body.payment && body.payment.amount > 0) {
            const p = await tx.hourlyPayment.create({ data: { stayId: s.id, amount: body.payment.amount, method: body.payment.method, note: "At check-out", createdById: ctx.userId } });
            s.payments.push(p);
          }
          const paid = money(s.payments.reduce((sum, p) => sum + Number(p.amount), 0));
          const due = money(tax.roomTotal - paid);
          if (due > 0.5 && !body.allowDue) throw new HotelError(`₹${due.toFixed(2)} is still due. Collect the payment or allow the pending amount.`);

          const seq = await nextSeq(tx, `hourlybill:${ctx.outletId}`);
          const billNumber = `HSB-${String(seq).padStart(4, "0")}`;
          await tx.hourlyStay.update({
            where: { id: s.id },
            data: {
              status: "CHECKED_OUT",
              checkedOutAt: now,
              billNumber,
              roomCharges: charge.rate,
              rateLabel: charge.label,
              discount,
              servicePercent: tax.servicePercent,
              serviceCharge: tax.roomService,
              taxPercent: tax.taxPercent,
              taxAmount: tax.taxAmount,
              total: tax.roomTotal,
            },
          });
          // Room safai ko
          await tx.room.update({ where: { id: room.id }, data: { status: "CLEANING", statusUpdatedAt: now } });
          return { message: `Checked out after ${durLabel(stayed)}. Bill ${billNumber}`, billNumber, total: tax.roomTotal, due: Math.max(0, due) };
        }

        case "pay": {
          if (s.status === "CANCELLED" || s.status === "NO_SHOW") throw new HotelError("This hourly stay is cancelled");
          await tx.hourlyPayment.create({ data: { stayId: s.id, amount: body.amount, method: body.method, note: s.status === "CHECKED_OUT" ? "Balance" : "Payment", createdById: ctx.userId } });
          return { message: "Payment saved" };
        }

        case "extend": {
          if (s.status !== "RESERVED" && s.status !== "CHECKED_IN") throw new HotelError("Hours can be changed only before check-out");
          const end = new Date(s.startAt.getTime() + body.hours * 3600_000);
          if (s.status === "CHECKED_IN" && end <= now) throw new HotelError(`The guest is already in the room till now. Choose more than ${durLabel(Math.ceil((now.getTime() - s.startAt.getTime()) / 60_000))}.`);
          const busy = await hourlyBusy(tx, { restaurantId: ctx.restaurantId, roomIds: [room.id], start: s.startAt, end, excludeStayId: s.id, now });
          const why = busy.get(room.id);
          if (why) throw new HotelError(`Room ${room.number} is not free for ${hoursLabel(body.hours)}: ${why}`, 409);
          const [setting, type] = await Promise.all([
            hourlySetting(ctx.outletId, tx),
            tx.roomType.findUnique({ where: { id: s.roomTypeId }, select: { baseRate: true } }),
          ]);
          const slab = slabFor(setting.rates, s.roomTypeId, Number(type?.baseRate ?? 0), body.hours);
          const rate = body.rate ?? slab.rate;
          if (rate < slab.rate && !(await canGiveDiscount(ctx, tx))) throw new HotelError(`A rate below the ${slab.label} (₹${slab.rate}): ${discountNotAllowed}`, 403);
          await tx.hourlyStay.update({ where: { id: s.id }, data: { hours: body.hours, endAt: end, rate } });
          return { message: `Now ${hoursLabel(body.hours)} · out by ${istTime(end)} · ₹${rate}` };
        }

        case "cancel": {
          if (s.status !== "RESERVED") throw new HotelError(s.status === "CHECKED_IN" ? "The guest is in the room. Check them out instead." : "Only a reserved hourly stay can be cancelled");
          await tx.hourlyStay.update({ where: { id: s.id }, data: { status: "CANCELLED", cancelledAt: now, cancelReason: body.reason || null } });
          const paid = money(s.payments.reduce((sum, p) => sum + Number(p.amount), 0));
          return { message: paid > 0 ? `Cancelled. ₹${paid} advance was taken; give it back if needed.` : "Hourly stay cancelled" };
        }
      }
    });

    return NextResponse.json({ success: true, data: result });
  } catch (error) {
    if (error instanceof HotelError) return jsonError(error.message, error.status);
    console.error("Hourly stay action error:", error);
    return jsonError("Something went wrong", 500);
  }
}
