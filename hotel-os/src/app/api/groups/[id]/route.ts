import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { jsonError, requireAuth } from "@/lib/api";
import { nextSeq } from "@/lib/counter";
import { HotelError, PAY_METHODS, computeBill, dateKey, money } from "@/lib/hotel";

type Params = { params: Promise<{ id: string }> };

async function loadGroup(id: string, outletId: string) {
  const g = await db.bookingGroup.findFirst({ where: { id, outletId } });
  if (!g) return null;
  const [bookings, hotel] = await Promise.all([
    db.booking.findMany({
      where: { groupId: g.id },
      include: { room: { select: { number: true } }, roomType: { select: { name: true } }, charges: { select: { amount: true } }, payments: { select: { amount: true } } },
    }),
    db.restaurant.findUnique({ where: { id: g.restaurantId }, select: { roomGstEnabled: true } }),
  ]);
  bookings.sort((a, b) => a.room.number.localeCompare(b.room.number, undefined, { numeric: true }));
  const rows = bookings.map((b) => {
    const bill = computeBill(b, !!hotel?.roomGstEnabled);
    const final = b.status === "CHECKED_OUT" && b.total != null;
    const total = final ? Number(b.total) : bill.total;
    return {
      id: b.id,
      bookingNumber: b.bookingNumber,
      status: b.status,
      roomNumber: b.room.number,
      roomType: b.roomType.name,
      checkIn: dateKey(b.checkIn),
      checkOut: dateKey(b.checkOut),
      nights: bill.nights,
      taxable: final ? Number(b.roomCharges ?? 0) - Number(b.discount) : bill.taxable,
      taxPercent: final ? Number(b.taxPercent ?? 0) : bill.taxPercent,
      tax: final ? Number(b.taxAmount ?? 0) : bill.taxAmount,
      extras: final ? Number(b.extraCharges ?? 0) : bill.extraCharges,
      total,
      paid: bill.paid,
      due: money(total - bill.paid),
    };
  });
  const live = rows.filter((r) => r.status !== "CANCELLED" && r.status !== "NO_SHOW");
  const sum = (k: "taxable" | "tax" | "extras" | "total" | "paid" | "due") => money(live.reduce((s, r) => s + r[k], 0));
  return {
    group: g,
    rows,
    totals: { taxable: sum("taxable"), tax: sum("tax"), extras: sum("extras"), total: sum("total"), paid: sum("paid"), due: sum("due") },
    allOut: live.length > 0 && live.every((r) => r.status === "CHECKED_OUT"),
  };
}

export async function GET(_request: Request, { params }: Params) {
  try {
    const auth = await requireAuth("frontdesk");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const { id } = await params;
    const data = await loadGroup(id, ctx.outletId);
    if (!data) return jsonError("Group not found", 404);
    const g = data.group;
    return NextResponse.json({
      success: true,
      data: {
        id: g.id,
        groupNumber: g.groupNumber,
        name: g.name,
        companyName: g.companyName,
        companyGstin: g.companyGstin,
        companyAddress: g.companyAddress,
        contactName: g.contactName,
        contactPhone: g.contactPhone,
        notes: g.notes,
        billNumber: g.billNumber,
        rooms: data.rows,
        totals: data.totals,
        allOut: data.allOut,
      },
    });
  } catch (error) {
    console.error("Get group error:", error);
    return jsonError("Something went wrong", 500);
  }
}

const schema = z.discriminatedUnion("action", [
  // Group ka paisa — jin rooms pe baaki hai unme baant do
  z.object({ action: z.literal("pay"), amount: z.coerce.number().positive("Enter an amount").max(10000000), method: z.enum(PAY_METHODS), note: z.string().trim().max(100).optional() }),
  z.object({
    action: z.literal("update"),
    name: z.string().trim().min(2).max(80).optional(),
    companyName: z.string().trim().max(120).optional(),
    companyGstin: z
      .string()
      .trim()
      .toUpperCase()
      .refine((v) => v === "" || /^[0-9]{2}[A-Z0-9]{10}[0-9A-Z]{3}$/.test(v), "GSTIN looks wrong (15 characters)")
      .optional(),
    companyAddress: z.string().trim().max(300).optional(),
  }),
  // Group bill number — sab check-out ke baad
  z.object({ action: z.literal("bill") }),
]);

export async function PATCH(request: Request, { params }: Params) {
  try {
    const auth = await requireAuth("frontdesk");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const { id } = await params;
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError(parsed.error.issues[0]?.message || "Invalid details", 400);
    const body = parsed.data;
    const data = await loadGroup(id, ctx.outletId);
    if (!data) return jsonError("Group not found", 404);

    if (body.action === "update") {
      await db.bookingGroup.update({
        where: { id },
        data: {
          name: body.name,
          companyName: body.companyName === undefined ? undefined : body.companyName || null,
          companyGstin: body.companyGstin === undefined ? undefined : body.companyGstin || null,
          companyAddress: body.companyAddress === undefined ? undefined : body.companyAddress || null,
        },
      });
      return NextResponse.json({ success: true, data: { message: "Saved" } });
    }

    if (body.action === "bill") {
      if (!data.allOut) return jsonError("Check out all rooms first", 400);
      if (data.group.billNumber) return NextResponse.json({ success: true, data: { message: data.group.billNumber } });
      const bill = await db.$transaction(async (tx) => {
        const seq = await nextSeq(tx, `groupbill:${ctx.outletId}`);
        const billNumber = `GB-${String(seq).padStart(4, "0")}`;
        const { count } = await tx.bookingGroup.updateMany({ where: { id, billNumber: null }, data: { billNumber } });
        if (!count) throw new HotelError("Bill was already made");
        return billNumber;
      });
      return NextResponse.json({ success: true, data: { message: bill } });
    }

    // pay — baaki wale rooms mein kram se; bacha toh aakhri room pe (advance)
    const live = data.rows.filter((r) => r.status !== "CANCELLED" && r.status !== "NO_SHOW");
    if (!live.length) return jsonError("No rooms in this group", 400);
    let left = body.amount;
    const parts: { bookingId: string; amount: number }[] = [];
    for (const r of live) {
      if (left <= 0) break;
      if (r.due <= 0) continue;
      const take = money(Math.min(left, r.due));
      parts.push({ bookingId: r.id, amount: take });
      left = money(left - take);
    }
    if (left > 0) parts.push({ bookingId: live[live.length - 1].id, amount: left });
    await db.$transaction(
      parts.map((p) =>
        db.bookingPayment.create({
          data: { bookingId: p.bookingId, amount: p.amount, method: body.method, note: body.note || `Group payment (${data.group.groupNumber})`, createdById: ctx.userId },
        })
      )
    );
    return NextResponse.json({ success: true, data: { message: `Payment added to ${parts.length} room${parts.length === 1 ? "" : "s"}` } });
  } catch (error) {
    if (error instanceof HotelError) return jsonError(error.message, error.status);
    console.error("Update group error:", error);
    return jsonError("Something went wrong", 500);
  }
}
