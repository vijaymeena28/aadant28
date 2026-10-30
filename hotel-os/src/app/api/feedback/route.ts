import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { jsonError, requireAuth } from "@/lib/api";

// Hotel guest feedback (check-out ke baad) — owner / manager. ?low=1 sirf 1-3 star. Pichhle 90 din, naye pehle
export async function GET(request: Request) {
  try {
    const auth = await requireAuth("reports");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const low = new URL(request.url).searchParams.get("low") === "1";
    const since = new Date(Date.now() - 90 * 86_400_000);
    const base = { outletId: ctx.outletId, createdAt: { gte: since } };

    const [rows, stats, unread] = await Promise.all([
      db.guestFeedback.findMany({
        where: { ...base, ...(low ? { rating: { lte: 3 } } : {}) },
        orderBy: { createdAt: "desc" },
        take: 200,
        select: { id: true, rating: true, comment: true, guestName: true, guestPhone: true, status: true, bookingId: true, createdAt: true },
      }),
      db.guestFeedback.groupBy({ by: ["rating"], where: base, _count: { _all: true } }),
      db.guestFeedback.count({ where: { ...base, rating: { lte: 3 }, status: "NEW" } }),
    ]);
    const bookings = await db.booking.findMany({
      where: { id: { in: rows.map((r) => r.bookingId).filter((x): x is string => !!x) } },
      select: { id: true, bookingNumber: true, checkOut: true, room: { select: { number: true } } },
    });
    const stay = new Map(bookings.map((b) => [b.id, b]));
    const total = stats.reduce((n, s) => n + s._count._all, 0);
    const sum = stats.reduce((n, s) => n + s.rating * s._count._all, 0);

    return NextResponse.json({
      success: true,
      data: {
        stats: {
          total,
          average: total ? Math.round((sum / total) * 10) / 10 : null,
          byStar: [5, 4, 3, 2, 1].map((star) => ({ star, count: stats.find((s) => s.rating === star)?._count._all ?? 0 })),
          unreadLow: unread,
        },
        rows: rows.map((r) => {
          const b = r.bookingId ? stay.get(r.bookingId) : null;
          return {
            id: r.id,
            rating: r.rating,
            comment: r.comment,
            guestName: r.guestName,
            guestPhone: r.guestPhone,
            status: r.status,
            createdAt: r.createdAt,
            stay: b ? { bookingId: b.id, number: b.bookingNumber, room: b.room.number } : null,
          };
        }),
      },
    });
  } catch (error) {
    console.error("Feedback list error:", error);
    return jsonError("Something went wrong", 500);
  }
}

// Padh liya / guest ko call kar liya
const patchSchema = z.object({ id: z.string().min(1), status: z.enum(["NEW", "SEEN"]) });

export async function PATCH(request: Request) {
  try {
    const auth = await requireAuth("reports");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const parsed = patchSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError("Invalid request", 400);
    const { count } = await db.guestFeedback.updateMany({ where: { id: parsed.data.id, outletId: ctx.outletId }, data: { status: parsed.data.status } });
    if (!count) return jsonError("Feedback not found", 404);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Feedback update error:", error);
    return jsonError("Something went wrong", 500);
  }
}
