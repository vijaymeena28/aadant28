import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { jsonError, requireAuth } from "@/lib/api";
import { canGiveDiscount } from "@/lib/hotel/discount";

// Discount ki manzoori — sirf owner / ijazat wale. ?count=1 — ginti (alarm). ?bookingId= — ek booking ke pending
export async function GET(request: Request) {
  try {
    const auth = await requireAuth("frontdesk");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const url = new URL(request.url);
    const bookingId = url.searchParams.get("bookingId");

    // Booking page — pending sabko dikhe (front desk ko pata rahe), manzoor sirf approver kare
    if (bookingId) {
      const rows = await db.discountRequest.findMany({ where: { bookingId, outletId: ctx.outletId, status: "PENDING" }, orderBy: { createdAt: "asc" } });
      return NextResponse.json({
        success: true,
        data: {
          canApprove: await canGiveDiscount(ctx),
          pending: rows.map((r) => ({
            id: r.id,
            kind: r.kind,
            amount: Number(r.amount),
            oldRate: r.oldRate == null ? null : Number(r.oldRate),
            reason: r.reason,
            mine: r.requestedById === ctx.userId,
            createdAt: r.createdAt,
          })),
        },
      });
    }

    if (!(await canGiveDiscount(ctx))) return jsonError("Only the owner or staff allowed in Staff settings can approve discounts", 403);
    if (url.searchParams.get("count") === "1") {
      const pending = await db.discountRequest.count({ where: { outletId: ctx.outletId, status: "PENDING" } });
      return NextResponse.json({ success: true, data: { pending } });
    }

    const done = url.searchParams.get("view") === "done";
    const rows = await db.discountRequest.findMany({
      where: { outletId: ctx.outletId, status: done ? { in: ["APPROVED", "REJECTED"] } : "PENDING" },
      orderBy: { createdAt: done ? "desc" : "asc" },
      take: 100,
    });
    const [bookings, users] = await Promise.all([
      db.booking.findMany({
        where: { id: { in: rows.map((r) => r.bookingId) } },
        select: { id: true, bookingNumber: true, room: { select: { number: true } }, guest: { select: { name: true } }, roomType: { select: { name: true, baseRate: true } } },
      }),
      db.user.findMany({ where: { id: { in: rows.flatMap((r) => [r.requestedById, r.decidedById ?? ""]) } }, select: { id: true, name: true } }),
    ]);
    const name = (id: string | null) => users.find((u) => u.id === id)?.name ?? "";

    return NextResponse.json({
      success: true,
      data: rows.map((r) => {
        const b = bookings.find((x) => x.id === r.bookingId);
        return {
          id: r.id,
          kind: r.kind,
          status: r.status,
          amount: Number(r.amount),
          oldRate: r.oldRate == null ? null : Number(r.oldRate),
          reason: r.reason,
          requestedBy: name(r.requestedById),
          decidedBy: name(r.decidedById),
          createdAt: r.createdAt,
          decidedAt: r.decidedAt,
          bookingId: r.bookingId,
          bookingNumber: b?.bookingNumber ?? "",
          roomNumber: b?.room.number ?? "",
          guestName: b?.guest.name ?? "",
          roomType: b?.roomType.name ?? "",
          typeRate: b ? Number(b.roomType.baseRate) : null,
        };
      }),
    });
  } catch (error) {
    console.error("List discount requests error:", error);
    return jsonError("Something went wrong", 500);
  }
}
