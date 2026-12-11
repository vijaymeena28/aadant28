import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { jsonError } from "@/lib/api";
import { rateLimit, clientIp } from "@/lib/rate-limit";
import { notifyRestaurant } from "@/lib/push";

// Bill (WhatsApp link) ke baad guest ki rating — bina login, bill ka shareToken hi pehchaan.
// 4-5 star → restaurant ka Google review link; 1-3 star → sirf owner ko (phone alert), Google pe nahi.
const TOKEN = /^[A-Za-z0-9_-]{20,40}$/;

async function load(token: string) {
  if (!TOKEN.test(token)) return null;
  return db.invoice.findFirst({
    where: { shareToken: token, restaurant: { isActive: true } },
    select: { id: true, restaurantId: true, outletId: true, customerName: true, customerPhone: true, tableLabel: true, invoiceNumber: true, restaurant: { select: { googleReviewUrl: true } } },
  });
}

export async function GET(request: Request) {
  const token = new URL(request.url).searchParams.get("token") ?? "";
  const inv = await load(token);
  if (!inv) return jsonError("Bill not found", 404);
  const fb = await db.guestFeedback.findUnique({ where: { invoiceId: inv.id }, select: { rating: true, comment: true } });
  return NextResponse.json({ success: true, data: { feedback: fb, reviewUrl: fb && fb.rating >= 4 ? inv.restaurant.googleReviewUrl : null } });
}

const schema = z.object({
  token: z.string(),
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().max(500).optional(),
});

export async function POST(request: Request) {
  try {
    if (!(await rateLimit(`feedback:ip:${clientIp(request)}`, 20, 60 * 60_000))) return jsonError("Too many tries. Please try again later.", 429);
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError("Please choose a rating", 400);
    const d = parsed.data;
    const inv = await load(d.token);
    if (!inv) return jsonError("Bill not found", 404);

    const data = { rating: d.rating, comment: d.comment || null, status: "NEW" };
    const before = await db.guestFeedback.findUnique({ where: { invoiceId: inv.id }, select: { rating: true, comment: true } });
    await db.guestFeedback.upsert({
      where: { invoiceId: inv.id },
      create: { ...data, restaurantId: inv.restaurantId, outletId: inv.outletId, source: "RESTAURANT", invoiceId: inv.id, guestName: inv.customerName, guestPhone: inv.customerPhone },
      update: data,
    });

    // Kam rating (ya kam rating pe naya comment) — owner / manager ke phone pe, taaki guest ko turant call kar sakein
    const changed = !before || before.rating !== d.rating || (before.comment ?? "") !== (d.comment ?? "");
    if (d.rating <= 3 && changed) {
      const who = [inv.customerName, inv.tableLabel].filter(Boolean).join(" · ") || `Bill ${inv.invoiceNumber}`;
      await notifyRestaurant(
        inv.restaurantId,
        { title: `${d.rating}★ feedback — ${who}`, body: d.comment || "No comment. Tap to see.", url: "/dashboard/feedback", tag: `feedback-${inv.id}` },
        "insights",
        inv.outletId
      ).catch(() => {});
    }
    return NextResponse.json({ success: true, data: { reviewUrl: d.rating >= 4 ? inv.restaurant.googleReviewUrl : null } });
  } catch (error) {
    console.error("Public feedback error:", error);
    return jsonError("Something went wrong. Please try again.", 500);
  }
}
