import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireAuth, jsonError } from "@/lib/api";
import { getProgram } from "@/lib/loyalty";

const CAN_CONFIGURE = ["OWNER", "MANAGER"];

// GET — Program settings + rewards + stats + top members
export async function GET() {
  try {
    const auth = await requireAuth("rewards");
    if (auth.error) return auth.error;
    const { ctx } = auth;

    const [program, rewards, members, stampsGiven, redemptions] = await Promise.all([
      getProgram(ctx.restaurantId),
      db.loyaltyReward.findMany({ where: { restaurantId: ctx.restaurantId }, orderBy: { stampsRequired: "asc" } }),
      db.loyaltyCard.findMany({
        where: { restaurantId: ctx.restaurantId },
        include: {
          customer: { select: { name: true, phone: true, lastVisit: true } },
          _count: { select: { redemptions: true } },
        },
        orderBy: { totalStamps: "desc" },
        take: 50,
      }),
      db.loyaltyStamp.count({ where: { card: { restaurantId: ctx.restaurantId } } }),
      db.loyaltyRedemption.count({ where: { card: { restaurantId: ctx.restaurantId } } }),
    ]);

    const itemIds = rewards.map((r) => r.menuItemId).filter(Boolean) as string[];
    const items = itemIds.length
      ? await db.menuItem.findMany({ where: { id: { in: itemIds } }, select: { id: true, name: true, basePrice: true } })
      : [];

    return NextResponse.json({
      success: true,
      data: {
        canConfigure: CAN_CONFIGURE.includes(ctx.role),
        program,
        rewards: rewards.map((r) => {
          const item = items.find((i) => i.id === r.menuItemId);
          return {
            id: r.id,
            title: r.title,
            type: r.type,
            stampsRequired: r.stampsRequired,
            value: Number(r.value),
            maxDiscount: r.maxDiscount != null ? Number(r.maxDiscount) : null,
            menuItemId: r.menuItemId,
            menuItemName: item?.name ?? null,
            menuItemPrice: item ? Number(item.basePrice) : null,
            isActive: r.isActive,
          };
        }),
        stats: { members: await db.loyaltyCard.count({ where: { restaurantId: ctx.restaurantId } }), stampsGiven, redemptions },
        members: members.map((m) => ({
          name: m.customer.name,
          phone: m.customer.phone,
          stamps: m.stamps,
          totalStamps: m.totalStamps,
          rewardsUsed: m._count.redemptions,
          lastStampAt: m.lastStampAt,
        })),
      },
    });
  } catch (error) {
    console.error("Get loyalty error:", error);
    return jsonError("Something went wrong", 500);
  }
}

const programSchema = z.object({
  enabled: z.boolean().optional(),
  cardName: z.string().trim().min(2).max(40).optional(),
  stampIcon: z.string().trim().min(1).max(8).optional(),
  minBillAmount: z.number().min(0).max(100000).optional(),
  maxStampsPerDay: z.number().int().min(1).max(5).optional(),
  expiryDays: z.number().int().min(7).max(730).nullable().optional(),
});

// PATCH — Program settings (owner/manager)
export async function PATCH(request: Request) {
  try {
    const auth = await requireAuth("rewards");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    if (!CAN_CONFIGURE.includes(ctx.role)) return jsonError("Only the owner or manager can change the stamp card", 403);

    const parsed = programSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError(parsed.error.issues[0]?.message || "Invalid settings", 400);
    const data = parsed.data;

    if (data.enabled) {
      const count = await db.loyaltyReward.count({ where: { restaurantId: ctx.restaurantId, isActive: true } });
      if (count === 0) return jsonError("Add at least one reward before turning on the stamp card", 400);
    }

    await db.loyaltyProgram.upsert({
      where: { restaurantId: ctx.restaurantId },
      update: data,
      create: { restaurantId: ctx.restaurantId, ...data },
    });

    return NextResponse.json({ success: true, data: await getProgram(ctx.restaurantId) });
  } catch (error) {
    console.error("Update loyalty program error:", error);
    return jsonError("Something went wrong", 500);
  }
}
