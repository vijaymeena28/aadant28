import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { jsonError } from "@/lib/api";
import { rateLimit, clientIp } from "@/lib/rate-limit";
import { notifyHotel } from "@/lib/push";

// Stay ke baad guest ki rating — bina login, booking ka publicToken (bill link wala) hi pehchaan.
// 4-5 star → hotel ka Google review link; 1-3 star → sirf owner ko (phone alert), Google pe nahi.
const TOKEN = /^[A-Za-z0-9_-]{16,40}$/;

async function load(token: string) {
  if (!TOKEN.test(token)) return null;
  const b = await db.booking.findUnique({
    where: { publicToken: token, outlet: { restaurant: { isActive: true } } },
    select: { id: true, restaurantId: true, outletId: true, bookingNumber: true, guest: { select: { name: true, phone: true } }, room: { select: { number: true } } },
  });
  if (!b) return null;
  const [info, hotel] = await Promise.all([
    db.guestInfo.findUnique({ where: { outletId: b.outletId }, select: { reviewUrl: true } }),
    db.restaurant.findUnique({ where: { id: b.restaurantId }, select: { googleReviewUrl: true } }),
  ]);
  return { ...b, reviewUrl: info?.reviewUrl || hotel?.googleReviewUrl || null };
}

export async function GET(request: Request) {
  const b = await load(new URL(request.url).searchParams.get("token") ?? "");
  if (!b) return jsonError("Stay not found", 404);
  const fb = await db.guestFeedback.findUnique({ where: { bookingId: b.id }, select: { rating: true, comment: true } });
  return NextResponse.json({ success: true, data: { feedback: fb, reviewUrl: fb && fb.rating >= 4 ? b.reviewUrl : null } });
}

const schema = z.object({
  token: z.string(),
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().max(500).optional(),
});

export async function POST(request: Request) {
  try {
    if (!(await rateLimit(`hotel-feedback:ip:${clientIp(request)}`, 20, 60 * 60_000))) return jsonError("Too many tries. Please try again later.", 429);
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError("Please choose a rating", 400);
    const d = parsed.data;
    const b = await load(d.token);
    if (!b) return jsonError("Stay not found", 404);

    const data = { rating: d.rating, comment: d.comment || null, status: "NEW" };
    const before = await db.guestFeedback.findUnique({ where: { bookingId: b.id }, select: { rating: true, comment: true } });
    await db.guestFeedback.upsert({
      where: { bookingId: b.id },
      create: { ...data, restaurantId: b.restaurantId, outletId: b.outletId, source: "HOTEL", bookingId: b.id, guestName: b.guest.name, guestPhone: b.guest.phone },
      update: data,
    });

    // Kam rating — owner / manager ke phone pe, taaki guest ko turant call kar sakein
    const changed = !before || before.rating !== d.rating || (before.comment ?? "") !== (d.comment ?? "");
    if (d.rating <= 3 && changed) {
      await notifyHotel(
        b.restaurantId,
        { title: `${d.rating}★ feedback — ${b.guest.name} (Room ${b.room.number})`, body: d.comment || "No comment. Tap to see.", url: "/hotel/dashboard/feedback", tag: `feedback-${b.id}` },
        "reports",
        b.outletId
      ).catch(() => {});
    }
    return NextResponse.json({ success: true, data: { reviewUrl: d.rating >= 4 ? b.reviewUrl : null } });
  } catch (error) {
    console.error("Hotel feedback error:", error);
    return jsonError("Something went wrong. Please try again.", 500);
  }
}
