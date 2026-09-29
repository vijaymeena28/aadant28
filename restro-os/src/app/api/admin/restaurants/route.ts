import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/admin";
import { isFreeUser } from "@/lib/subscription";

// GET — Saare restaurants + owner + plan kab tak valid
export async function GET() {
  try {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;

    const restaurants = await db.restaurant.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        restaurantUsers: {
          where: { role: "OWNER" },
          include: { user: { select: { id: true, name: true, email: true, phone: true, isSaasAdmin: true } } },
        },
        _count: { select: { orders: true } },
      },
    });

    // Saari subscriptions ek saath — restaurant ya owner se match
    const ownerIds = restaurants.flatMap((r) => r.restaurantUsers.map((u) => u.userId));
    const subs = await db.subscription.findMany({
      where: {
        status: { in: ["ACTIVE", "CANCELLED"] },
        OR: [{ restaurantId: { in: restaurants.map((r) => r.id) } }, { userId: { in: ownerIds } }],
      },
      include: { plan: { select: { displayName: true } } },
      orderBy: { endDate: "desc" },
    });

    const now = new Date();
    const data = restaurants.map((r) => {
      const owners = r.restaurantUsers.map((u) => u.user);
      const mine = subs.filter((s) => s.restaurantId === r.id || owners.some((o) => o.id === s.userId));
      const active = mine.find((s) => s.status === "ACTIVE" && s.endDate && s.endDate >= now);
      const last = mine.find((s) => s.status === "ACTIVE" && s.endDate);
      const free = owners.some((o) => isFreeUser(o));
      const status = free ? "FREE_ACCOUNT" : active ? "ACTIVE" : last ? "EXPIRED" : "NEVER";
      return {
        id: r.id,
        name: r.name,
        slug: r.slug,
        city: r.city,
        phone: r.phone,
        isActive: r.isActive,
        createdAt: r.createdAt,
        orders: r._count.orders,
        owners: owners.map((o) => ({ name: o.name, email: o.email, phone: o.phone })),
        status,
        validTill: active?.endDate ?? last?.endDate ?? null,
        plan: active
          ? { id: active.id, name: active.plan.displayName, source: active.source, note: active.note }
          : null,
      };
    });

    const plans = await db.plan.findMany({ where: { isActive: true }, orderBy: { sortOrder: "asc" }, select: { id: true, displayName: true } });

    return NextResponse.json({ success: true, data: { restaurants: data, plans } });
  } catch (error) {
    console.error("Admin restaurants error:", error);
    return NextResponse.json({ success: false, error: "Something went wrong" }, { status: 500 });
  }
}

const actionSchema = z.discriminatedUnion("action", [
  // Free plan do — din admin chunta hai. Pehle se active ho toh uske baad jud jaata hai
  z.object({
    action: z.literal("grant"),
    restaurantId: z.string().min(1),
    planId: z.string().min(1),
    days: z.number().int().min(1).max(3650),
    note: z.string().trim().max(200).optional(),
  }),
  // Plan abhi band karo
  z.object({ action: z.literal("revoke"), subscriptionId: z.string().min(1) }),
]);

export async function POST(request: Request) {
  try {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;

    const parsed = actionSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ success: false, error: parsed.error.issues[0]?.message || "Invalid request" }, { status: 400 });
    const body = parsed.data;

    if (body.action === "revoke") {
      const sub = await db.subscription.findUnique({ where: { id: body.subscriptionId } });
      if (!sub) return NextResponse.json({ success: false, error: "Plan not found" }, { status: 404 });
      await db.subscription.update({
        where: { id: sub.id },
        data: { status: "CANCELLED", endDate: new Date(), note: `${sub.note ? sub.note + " · " : ""}Ended by admin ${auth.admin.email}` },
      });
      return NextResponse.json({ success: true });
    }

    const restaurant = await db.restaurant.findUnique({
      where: { id: body.restaurantId },
      include: { restaurantUsers: { where: { role: "OWNER" }, take: 1 } },
    });
    const owner = restaurant?.restaurantUsers[0];
    if (!restaurant || !owner) return NextResponse.json({ success: false, error: "Restaurant or owner not found" }, { status: 404 });
    const plan = await db.plan.findUnique({ where: { id: body.planId } });
    if (!plan) return NextResponse.json({ success: false, error: "Plan not found" }, { status: 404 });

    const now = new Date();
    const current = await db.subscription.findFirst({
      where: {
        status: "ACTIVE",
        endDate: { gt: now },
        OR: [{ restaurantId: restaurant.id }, { userId: owner.userId }],
      },
      orderBy: { endDate: "desc" },
    });
    const startDate = current?.endDate && current.endDate > now ? current.endDate : now;
    const endDate = new Date(startDate);
    endDate.setDate(endDate.getDate() + body.days);

    const sub = await db.subscription.create({
      data: {
        userId: owner.userId,
        restaurantId: restaurant.id,
        planId: plan.id,
        status: "ACTIVE",
        amount: 0,
        source: "ADMIN_GRANT",
        grantedBy: auth.admin.id,
        note: body.note || `Free ${body.days} days by admin`,
        startDate,
        endDate,
      },
    });

    return NextResponse.json({ success: true, data: { endDate: sub.endDate } });
  } catch (error) {
    console.error("Admin grant error:", error);
    return NextResponse.json({ success: false, error: "Something went wrong" }, { status: 500 });
  }
}
