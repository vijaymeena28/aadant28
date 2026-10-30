import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { jsonError, requireAuth } from "@/lib/api";
import { addDays, dateKey, today } from "@/lib/hotel";

// "Aaj ke WhatsApp" — staff ko kisko kya bhejna hai (haath se, wa.me): nayi booking ka confirm, kal aane walon ko reminder, check-out hue ko review.
// Bheja (share route) ya "Skip" kiya → whatsapp_messages mein row, list se hat jaata hai. Group mein ek hi.

type TodoKind = "confirm" | "reminder" | "review";
const LOG_KIND: Record<TodoKind, string> = { confirm: "BOOKING_CONFIRM", reminder: "ARRIVAL_REMINDER", review: "REVIEW_REQUEST" };

export async function GET() {
  try {
    const auth = await requireAuth("frontdesk");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const now = today();
    const recent = new Date(Date.now() - 3 * 24 * 3600_000);
    const select = { id: true, bookingNumber: true, groupId: true, checkIn: true, guest: { select: { name: true } }, room: { select: { number: true } } } as const;

    const [newOnes, tomorrow, checkedOut, info, hotel] = await Promise.all([
      // Pichhle 3 din mein bani, aage aane wali (walk-in nahi — woh saamne the)
      db.booking.findMany({ where: { outletId: ctx.outletId, status: "RESERVED", createdAt: { gte: recent }, checkIn: { gt: now }, source: { not: "WALK_IN" } }, select, orderBy: { createdAt: "desc" }, take: 50 }),
      db.booking.findMany({ where: { outletId: ctx.outletId, status: "RESERVED", checkIn: addDays(now, 1) }, select, take: 50 }),
      db.booking.findMany({ where: { outletId: ctx.outletId, status: "CHECKED_OUT", checkedOutAt: { gte: recent } }, select, orderBy: { checkedOutAt: "desc" }, take: 50 }),
      db.guestInfo.findUnique({ where: { outletId: ctx.outletId }, select: { reviewUrl: true } }),
      db.restaurant.findUnique({ where: { id: ctx.restaurantId }, select: { googleReviewUrl: true } }),
    ]);
    const hasReviewLink = !!(info?.reviewUrl || hotel?.googleReviewUrl);

    // Kal aane wale ko alag se "confirm" kyun — reminder hi kaafi
    const tomorrowIds = new Set(tomorrow.map((b) => b.id));
    const lists: { kind: TodoKind; rows: typeof newOnes }[] = [
      { kind: "confirm", rows: newOnes.filter((b) => !tomorrowIds.has(b.id)) },
      { kind: "reminder", rows: tomorrow },
      // Feedback link Google link ke bina bhi chalta hai (achhi rating pe Google ka button tabhi jab link ho)
      { kind: "review", rows: checkedOut },
    ];

    // Jo bhej/skip ho chuke — group ke kisi bhi room pe ho gaya toh poora group
    const all = lists.flatMap((l) => l.rows);
    const groupIds = Array.from(new Set(all.map((b) => b.groupId).filter((g): g is string => !!g)));
    const groupBookings = groupIds.length ? await db.booking.findMany({ where: { groupId: { in: groupIds } }, select: { id: true, groupId: true } }) : [];
    const sent = await db.whatsAppMessage.findMany({
      where: { bookingId: { in: [...all.map((b) => b.id), ...groupBookings.map((b) => b.id)] }, kind: { in: Object.values(LOG_KIND) } },
      select: { bookingId: true, kind: true },
    });
    const sentKey = new Set(sent.map((m) => `${m.kind}:${m.bookingId}`));
    const groupOf = new Map(groupBookings.map((b) => [b.id, b.groupId]));
    const doneGroups = new Set(sent.map((m) => `${m.kind}:${groupOf.get(m.bookingId!) ?? ""}`));

    const out = lists.map(({ kind, rows }) => {
      const seen = new Set<string>();
      return {
        kind,
        items: rows
          .filter((b) => {
            const k = LOG_KIND[kind];
            if (sentKey.has(`${k}:${b.id}`)) return false;
            if (!b.groupId) return true;
            if (doneGroups.has(`${k}:${b.groupId}`) || seen.has(b.groupId)) return false;
            seen.add(b.groupId);
            return true;
          })
          .map((b) => ({ bookingId: b.id, bookingNumber: b.bookingNumber, guestName: b.guest.name, roomNumber: b.room.number, checkIn: dateKey(b.checkIn), group: !!b.groupId })),
      };
    });
    return NextResponse.json({ success: true, data: { lists: out, hasReviewLink, reviewWaiting: !hasReviewLink && checkedOut.length > 0 } });
  } catch (error) {
    console.error("WhatsApp todo error:", error);
    return jsonError("Something went wrong", 500);
  }
}

const skipSchema = z.object({ bookingId: z.string().min(1), kind: z.enum(["confirm", "reminder", "review"]) });

// Skip — is guest ko yeh message nahi bhejna
export async function POST(request: Request) {
  try {
    const auth = await requireAuth("frontdesk");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const parsed = skipSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError("Invalid details", 400);
    const { bookingId, kind } = parsed.data;
    const b = await db.booking.findFirst({ where: { id: bookingId, outletId: ctx.outletId }, select: { id: true, guest: { select: { phone: true } } } });
    if (!b) return jsonError("Booking not found", 404);
    if (!(await db.whatsAppMessage.findFirst({ where: { bookingId: b.id, kind: LOG_KIND[kind] }, select: { id: true } }))) {
      await db.whatsAppMessage
        .create({ data: { restaurantId: ctx.restaurantId, outletId: ctx.outletId, bookingId: b.id, kind: LOG_KIND[kind], to: b.guest.phone, status: "SKIPPED" } })
        .catch(() => {});
    }
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("WhatsApp todo skip error:", error);
    return jsonError("Something went wrong", 500);
  }
}
