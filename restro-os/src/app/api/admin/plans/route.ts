// SHARED (restaurant + hotel) — admin: kisi bhi business (restaurant / hotel) ko free plan do ya plan band karo
import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/admin";
import { logAdmin } from "@/lib/admin-log";

const actionSchema = z.discriminatedUnion("action", [
  // Free plan do — din admin chunta hai. Pehle se active ho toh uske baad jud jaata hai
  z.object({
    action: z.literal("grant"),
    restaurantId: z.string().min(1),
    planId: z.string().min(1),
    days: z.number().int().min(1).max(3650),
    note: z.string().trim().max(200).optional(),
  }),
  // Account ko plan (business abhi nahi bana) — app plan se tay hota hai; setup pe usi app ke business se judta hai
  z.object({
    action: z.literal("grantUser"),
    userId: z.string().min(1),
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
      await logAdmin(request, auth.admin.id, "PLAN_END", "Subscription", sub.id, { product: sub.product, planId: sub.planId, wasEnding: sub.endDate, userId: sub.userId }, sub.restaurantId);
      return NextResponse.json({ success: true });
    }

    if (body.action === "grantUser") {
      const [user, plan] = await Promise.all([
        db.user.findUnique({ where: { id: body.userId }, select: { id: true } }),
        db.plan.findUnique({ where: { id: body.planId } }),
      ]);
      if (!user) return NextResponse.json({ success: false, error: "Account not found" }, { status: 404 });
      if (!plan) return NextResponse.json({ success: false, error: "Plan not found" }, { status: 404 });
      const product = plan.product;
      // Is beech usi app ka business bana liya ho toh usi se jodo
      const owned = await db.restaurantUser.findFirst({
        where: { userId: user.id, role: "OWNER", restaurant: { businessType: product } },
        select: { restaurantId: true },
      });
      const now = new Date();
      const current = await db.subscription.findFirst({
        where: { userId: user.id, product, status: "ACTIVE", outletId: null, endDate: { gt: now } },
        orderBy: { endDate: "desc" },
      });
      const startDate = current?.endDate && current.endDate > now ? current.endDate : now;
      const endDate = new Date(startDate);
      endDate.setDate(endDate.getDate() + body.days);

      const sub = await db.subscription.create({
        data: {
          userId: user.id,
          restaurantId: owned?.restaurantId ?? null,
          planId: plan.id,
          product,
          status: "ACTIVE",
          amount: 0,
          source: "ADMIN_GRANT",
          grantedBy: auth.admin.id,
          note: body.note || `Free ${body.days} days by admin`,
          startDate,
          endDate,
        },
      });
      await logAdmin(request, auth.admin.id, "PLAN_GRANT", "Subscription", sub.id, { product, plan: plan.displayName ?? plan.name, days: body.days, toAccount: user.id, endDate, note: body.note ?? null }, owned?.restaurantId ?? null);
      return NextResponse.json({ success: true, data: { endDate: sub.endDate } });
    }

    const restaurant = await db.restaurant.findUnique({
      where: { id: body.restaurantId },
      include: { restaurantUsers: { where: { role: "OWNER" }, take: 1 } },
    });
    const owner = restaurant?.restaurantUsers[0];
    if (!restaurant || !owner) return NextResponse.json({ success: false, error: "Business or owner not found" }, { status: 404 });
    const plan = await db.plan.findUnique({ where: { id: body.planId } });
    if (!plan) return NextResponse.json({ success: false, error: "Plan not found" }, { status: 404 });

    // Plan usi product ka jo business hai — restaurant ko restaurant plan, hotel ko hotel plan
    const product = restaurant.businessType;
    if (plan.product !== product) return NextResponse.json({ success: false, error: "This plan is for the other app" }, { status: 400 });
    const now = new Date();
    const current = await db.subscription.findFirst({
      where: {
        status: "ACTIVE",
        product,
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
        product,
        status: "ACTIVE",
        amount: 0,
        source: "ADMIN_GRANT",
        grantedBy: auth.admin.id,
        note: body.note || `Free ${body.days} days by admin`,
        startDate,
        endDate,
      },
    });
    await logAdmin(request, auth.admin.id, "PLAN_GRANT", "Subscription", sub.id, { product, plan: plan.displayName ?? plan.name, days: body.days, toAccount: owner.userId, endDate, note: body.note ?? null }, restaurant.id);

    return NextResponse.json({ success: true, data: { endDate: sub.endDate } });
  } catch (error) {
    console.error("Admin grant error:", error);
    return NextResponse.json({ success: false, error: "Something went wrong" }, { status: 500 });
  }
}
