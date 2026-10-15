import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireAuth, jsonError } from "@/lib/api";

const DAY_MS = 86_400_000;
export const dynamic = "force-dynamic";

const DEFAULT_MESSAGE = "Hi {name}! We miss you at {restaurant}. Visit us this week and get 10% off on your bill — just show this message.";

// GET ?days=30 — jo customers itne din se nahi aaye (sirf jinhone number dete waqt haan kaha tha)
export async function GET(request: Request) {
  try {
    const auth = await requireAuth("customers");
    if (auth.error) return auth.error;
    const { restaurantId } = auth.ctx;
    const days = Math.min(365, Math.max(7, Number(new URL(request.url).searchParams.get("days")) || 30));

    const [restaurant, customers] = await Promise.all([
      db.restaurant.findUnique({ where: { id: restaurantId }, select: { name: true, winbackMessage: true } }),
      db.customer.findMany({
        where: {
          restaurantId,
          consentGiven: true,
          phone: { not: null },
          totalOrders: { gt: 0 },
          lastVisit: { lt: new Date(Date.now() - days * DAY_MS) },
        },
        orderBy: [{ totalSpend: "desc" }, { lastVisit: "desc" }],
        take: 200,
        select: { id: true, name: true, phone: true, totalOrders: true, totalSpend: true, lastVisit: true, winbackSentAt: true },
      }),
    ]);

    return NextResponse.json({
      success: true,
      data: {
        restaurantName: restaurant?.name ?? "",
        message: restaurant?.winbackMessage || DEFAULT_MESSAGE,
        customers: customers.map((c) => ({ ...c, totalSpend: Number(c.totalSpend) })),
      },
    });
  } catch (error) {
    console.error("Winback list error:", error);
    return jsonError("Something went wrong", 500);
  }
}

// PATCH { customerId } — WhatsApp bhej diya, "Sent" ka nishan
export async function PATCH(request: Request) {
  try {
    const auth = await requireAuth("customers");
    if (auth.error) return auth.error;
    const parsed = z.object({ customerId: z.string().uuid() }).safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError("Invalid request", 400);
    const updated = await db.customer.updateMany({
      where: { id: parsed.data.customerId, restaurantId: auth.ctx.restaurantId },
      data: { winbackSentAt: new Date() },
    });
    if (!updated.count) return jsonError("Customer not found", 404);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Winback mark error:", error);
    return jsonError("Something went wrong", 500);
  }
}

// PUT { message } — owner ka apna sandesh
export async function PUT(request: Request) {
  try {
    const auth = await requireAuth("customers");
    if (auth.error) return auth.error;
    const parsed = z.object({ message: z.string().trim().min(10, "Message is too short").max(500) }).safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError(parsed.error.issues[0]?.message || "Invalid message", 400);
    await db.restaurant.update({ where: { id: auth.ctx.restaurantId }, data: { winbackMessage: parsed.data.message } });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Winback message error:", error);
    return jsonError("Something went wrong", 500);
  }
}
