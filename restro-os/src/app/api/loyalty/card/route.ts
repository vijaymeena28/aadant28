import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireAuth, jsonError } from "@/lib/api";
import { addStamp, cardState, getActiveRewards, LoyaltyError, redeemReward } from "@/lib/loyalty";

const phoneSchema = z.string().trim().regex(/^[6-9]\d{9}$/, "Please enter a valid 10-digit mobile number");

// GET ?phone= — Counter pe customer ka card dekho
export async function GET(request: Request) {
  try {
    const auth = await requireAuth("rewards");
    if (auth.error) return auth.error;
    const { ctx } = auth;

    const phone = phoneSchema.safeParse(new URL(request.url).searchParams.get("phone") || "");
    if (!phone.success) return jsonError(phone.error.issues[0].message, 400);

    const customer = await db.customer.findUnique({
      where: { restaurantId_phone: { restaurantId: ctx.restaurantId, phone: phone.data } },
    });
    if (!customer) return NextResponse.json({ success: true, data: { customer: null } });

    return NextResponse.json({
      success: true,
      data: {
        customer: { name: customer.name, phone: customer.phone, totalOrders: customer.totalOrders },
        card: await cardState(ctx.restaurantId, customer.id),
      },
    });
  } catch (error) {
    console.error("Get card error:", error);
    return jsonError("Something went wrong", 500);
  }
}

const actionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("stamp"), phone: phoneSchema, name: z.string().trim().max(80).optional() }),
  z.object({ action: z.literal("redeem"), phone: phoneSchema, rewardId: z.string().min(1) }),
]);

// POST — Counter pe stamp do (walk-in) ya reward do (bill ke bahar)
export async function POST(request: Request) {
  try {
    const auth = await requireAuth("rewards");
    if (auth.error) return auth.error;
    const { ctx } = auth;

    const parsed = actionSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError(parsed.error.issues[0]?.message || "Invalid request", 400);
    const body = parsed.data;

    if (body.action === "stamp") {
      const result = await db.$transaction(async (tx) => {
        const customer = await tx.customer.upsert({
          where: { restaurantId_phone: { restaurantId: ctx.restaurantId, phone: body.phone } },
          update: { lastVisit: new Date(), ...(body.name ? { name: body.name } : {}) },
          create: { restaurantId: ctx.restaurantId, phone: body.phone, name: body.name || null, totalOrders: 0 },
        });
        return { customerId: customer.id, stamp: await addStamp(tx, {
          restaurantId: ctx.restaurantId,
          customerId: customer.id,
          source: "MANUAL",
          givenBy: ctx.userId,
        }) };
      });
      if (!result.stamp.added) return jsonError(result.stamp.reason || "Could not add a stamp", 400);
      return NextResponse.json({ success: true, data: await cardState(ctx.restaurantId, result.customerId) });
    }

    // redeem — staff ne reward de diya (jaise free item) bina app ke bill ke
    const customer = await db.customer.findUnique({
      where: { restaurantId_phone: { restaurantId: ctx.restaurantId, phone: body.phone } },
    });
    if (!customer) return jsonError("Customer not found", 404);
    const reward = (await getActiveRewards(ctx.restaurantId)).find((r) => r.id === body.rewardId);
    if (!reward) return jsonError("This reward is not available", 400);

    await db.$transaction((tx) =>
      redeemReward(tx, {
        restaurantId: ctx.restaurantId,
        customerId: customer.id,
        rewardId: reward.id,
        discount: 0,
        redeemedBy: ctx.userId,
      })
    );
    return NextResponse.json({ success: true, data: await cardState(ctx.restaurantId, customer.id) });
  } catch (error) {
    if (error instanceof LoyaltyError) return jsonError(error.message, 400);
    console.error("Card action error:", error);
    return jsonError("Something went wrong", 500);
  }
}
