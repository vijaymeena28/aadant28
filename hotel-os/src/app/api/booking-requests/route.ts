import { NextResponse, after } from "next/server";
import { db } from "@/lib/db";
import { jsonError, requireAuth } from "@/lib/api";
import { dateKey } from "@/lib/hotel";
import { purgeSoon } from "@/lib/hotel/retention";
import { createdIn, readRange } from "@/lib/hotel/date-range";
import { settleAdvance } from "@/lib/hotel/pay";
import { sweepInstant } from "@/lib/hotel/instant";

// QR se aayi booking requests. ?count=1 — sirf ginti (sidebar badge / alert)
export async function GET(request: Request) {
  try {
    const auth = await requireAuth("frontdesk");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const url = new URL(request.url);
    purgeSoon();

    // Website se "pay karke book" — paisa aaya par guest ka page band: hotel ke Razorpay se pooch lo (30 second mein ek baar)
    after(() => sweepInstant(ctx.outletId));

    // Jo request abhi payment par hai (room ruka hai, holdUntil) woh staff ke kaam ki nahi — paisa aate hi booking khud banti hai
    const pending = await db.bookingRequest.findMany({
      where: { outletId: ctx.outletId, status: "PENDING", holdUntil: null },
      select: { id: true },
      orderBy: { createdAt: "desc" },
    });
    // Advance "de diya" bola hai — hotel ko pakka karna hai
    const toConfirm = await db.bookingRequest.count({ where: { outletId: ctx.outletId, status: "ACCEPTED", advanceStatus: "CLAIMED" } });
    if (url.searchParams.get("count") === "1") {
      return NextResponse.json({ success: true, data: { pending: pending.length, latestId: pending[0]?.id ?? null, toConfirm } });
    }

    const view = url.searchParams.get("view") === "done" ? "done" : "open";
    const when = createdIn(readRange(url));
    const where =
      view === "open"
        ? { outletId: ctx.outletId, ...when, OR: [{ status: "PENDING" as const, holdUntil: null }, { status: "ACCEPTED" as const, advanceStatus: { in: ["PENDING" as const, "CLAIMED" as const] } }] }
        : { outletId: ctx.outletId, ...when, OR: [{ status: { in: ["REJECTED" as const, "CANCELLED" as const] } }, { status: "ACCEPTED" as const, advanceStatus: { in: ["NONE" as const, "PAID" as const] } }] };
    let rows = await db.bookingRequest.findMany({ where, orderBy: { createdAt: "desc" }, take: 100 });
    // Guest ne Razorpay pe paisa diya par uska page band ho gaya — hotel ke Razorpay se pooch lo (har request minute mein ek baar)
    if (view === "open") {
      const waiting = rows.filter((r) => r.status === "ACCEPTED" && r.razorpayOrderId).slice(0, 10);
      const settled = waiting.length ? await Promise.all(waiting.map((r) => settleAdvance(r.id))) : [];
      if (settled.some(Boolean)) rows = await db.bookingRequest.findMany({ where, orderBy: { createdAt: "desc" }, take: 100 });
    }
    const types = await db.roomType.findMany({ where: { outletId: ctx.outletId }, select: { id: true, name: true } });
    const typeName = new Map(types.map((t) => [t.id, t.name]));

    return NextResponse.json({
      success: true,
      data: {
        pending: pending.length,
        toConfirm,
        requests: rows.map((r) => ({
          id: r.id,
          status: r.status,
          guestName: r.guestName,
          guestPhone: r.guestPhone,
          qrLabel: r.qrLabel,
          roomType: typeName.get(r.roomTypeId) ?? "",
          checkIn: dateKey(r.checkIn),
          checkOut: dateKey(r.checkOut),
          adults: r.adults,
          children: r.children,
          estimate: Number(r.estimate),
          advanceAmount: Number(r.advanceAmount),
          advanceStatus: r.advanceStatus,
          advanceMethod: r.advanceMethod,
          bookingId: r.bookingId,
          createdAt: r.createdAt,
        })),
      },
    });
  } catch (error) {
    console.error("List booking requests error:", error);
    return jsonError("Something went wrong", 500);
  }
}
