import { NextResponse } from "next/server";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { requireAuth, jsonError } from "@/lib/api";

const DAY_MS = 86_400_000;
export const dynamic = "force-dynamic";

// GET ?offerId=&audience=all|regular|lapsed — kise offer bhejein (sirf jinhone contact ki haan kahi)
export async function GET(request: Request) {
  try {
    const auth = await requireAuth("offers");
    if (auth.error) return auth.error;
    const { restaurantId } = auth.ctx;
    const params = new URL(request.url).searchParams;
    const offerId = params.get("offerId") || "";
    const audience = params.get("audience") || "all";

    const offer = await db.offer.findFirst({ where: { id: offerId, restaurantId }, select: { id: true } });
    if (!offer) return jsonError("Offer not found", 404);

    const where: Prisma.CustomerWhereInput = { restaurantId, consentGiven: true, phone: { not: null }, totalOrders: { gt: 0 } };
    if (audience === "regular") where.totalOrders = { gte: 3 };
    if (audience === "lapsed") where.lastVisit = { lt: new Date(Date.now() - 30 * DAY_MS) };

    const [restaurant, customers] = await Promise.all([
      db.restaurant.findUnique({ where: { id: restaurantId }, select: { name: true } }),
      db.customer.findMany({
        where,
        orderBy: [{ totalOrders: "desc" }, { lastVisit: "desc" }],
        take: 300,
        select: { id: true, name: true, phone: true, totalOrders: true, lastVisit: true },
      }),
    ]);
    const sends = customers.length
      ? await db.offerSend.findMany({ where: { offerId, customerId: { in: customers.map((c) => c.id) } }, select: { customerId: true, sentAt: true } })
      : [];
    const sentAt = new Map(sends.map((s) => [s.customerId, s.sentAt]));

    return NextResponse.json({
      success: true,
      data: {
        restaurantName: restaurant?.name ?? "",
        customers: customers.map((c) => ({ ...c, sentAt: sentAt.get(c.id) ?? null })),
      },
    });
  } catch (error) {
    console.error("Offer send list error:", error);
    return jsonError("Something went wrong", 500);
  }
}

// PATCH { offerId, customerId } — WhatsApp bhej diya, "Sent" ka nishan
export async function PATCH(request: Request) {
  try {
    const auth = await requireAuth("offers");
    if (auth.error) return auth.error;
    const parsed = z.object({ offerId: z.string().uuid(), customerId: z.string().uuid() }).safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError("Invalid request", 400);
    const { offerId, customerId } = parsed.data;
    const [offer, customer] = await Promise.all([
      db.offer.findFirst({ where: { id: offerId, restaurantId: auth.ctx.restaurantId }, select: { id: true } }),
      db.customer.findFirst({ where: { id: customerId, restaurantId: auth.ctx.restaurantId }, select: { id: true } }),
    ]);
    if (!offer || !customer) return jsonError("Not found", 404);
    await db.offerSend.upsert({
      where: { offerId_customerId: { offerId, customerId } },
      create: { offerId, customerId },
      update: { sentAt: new Date() },
    });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Offer send mark error:", error);
    return jsonError("Something went wrong", 500);
  }
}
