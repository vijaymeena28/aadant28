import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { jsonError, requireAuth } from "@/lib/api";
import { createdIn, readRange } from "@/lib/hotel/date-range";

// Room ke QR se aaye orders / requests. view=open (NEW + ACCEPTED) | done. ?count=1 — sirf naye ki ginti (alert)
export async function GET(request: Request) {
  try {
    const auth = await requireAuth("roomservice");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const url = new URL(request.url);
    // Restaurant desk ko sirf khane ke order (safai / saman / shikayat front desk aur housekeeping ke)
    const only = ctx.role === "RESTAURANT" ? { kind: "ORDER" as const } : {};

    if (url.searchParams.get("count") === "1") {
      const fresh = await db.serviceRequest.findMany({
        where: { outletId: ctx.outletId, status: "NEW", ...only },
        orderBy: { createdAt: "desc" },
        select: { id: true },
      });
      return NextResponse.json({ success: true, data: { pending: fresh.length, latestId: fresh[0]?.id ?? null } });
    }

    const done = url.searchParams.get("view") === "done";
    const rows = await db.serviceRequest.findMany({
      where: { outletId: ctx.outletId, ...only, ...createdIn(readRange(url)), status: done ? { in: ["DONE", "CANCELLED"] } : { in: ["NEW", "ACCEPTED"] } },
      orderBy: { createdAt: done ? "desc" : "asc" },
      take: done ? 100 : 200,
    });
    const [rooms, bookings] = await Promise.all([
      db.room.findMany({ where: { id: { in: rows.map((r) => r.roomId) } }, select: { id: true, number: true } }),
      db.booking.findMany({ where: { id: { in: rows.map((r) => r.bookingId) } }, select: { id: true, guest: { select: { name: true, phone: true } } } }),
    ]);

    return NextResponse.json({
      success: true,
      data: rows.map((r) => {
        const b = bookings.find((x) => x.id === r.bookingId);
        return {
          id: r.id,
          kind: r.kind,
          status: r.status,
          roomNumber: rooms.find((x) => x.id === r.roomId)?.number ?? "",
          guestName: b?.guest.name ?? "",
          guestPhone: b?.guest.phone ?? "",
          bookingId: r.bookingId,
          items: r.items,
          total: Number(r.total),
          staffType: r.staffType,
          message: r.message,
          rating: r.rating,
          createdAt: r.createdAt,
          updatedAt: r.updatedAt,
        };
      }),
    });
  } catch (error) {
    console.error("List service requests error:", error);
    return jsonError("Something went wrong", 500);
  }
}
