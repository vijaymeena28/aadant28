import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireAuth, jsonError } from "@/lib/api";

const CAN_CONFIGURE = ["OWNER", "MANAGER"];

const rewardSchema = z
  .object({
    title: z.string().trim().min(2, "Please enter a reward name").max(60),
    stampsRequired: z.number().int().min(1, "At least 1 stamp").max(50, "Maximum 50 stamps"),
    type: z.enum(["FREE_ITEM", "FLAT", "PERCENT", "CUSTOM"]),
    value: z.number().min(0).max(100000).default(0),
    maxDiscount: z.number().min(0).max(100000).nullable().optional(),
    menuItemId: z.string().nullable().optional(),
    isActive: z.boolean().optional(),
  })
  .superRefine((r, c) => {
    if (r.type === "FLAT" && r.value <= 0) c.addIssue({ code: "custom", message: "Please enter the ₹ amount" });
    if (r.type === "PERCENT" && (r.value <= 0 || r.value > 100)) c.addIssue({ code: "custom", message: "Percent must be between 1 and 100" });
    if (r.type === "FREE_ITEM" && !r.menuItemId) c.addIssue({ code: "custom", message: "Please choose the free menu item" });
  });

async function guard() {
  const auth = await requireAuth("rewards");
  if (auth.error) return { error: auth.error };
  if (!CAN_CONFIGURE.includes(auth.ctx.role)) {
    return { error: jsonError("Only the owner or manager can change rewards", 403) };
  }
  return { ctx: auth.ctx };
}

async function checkItem(restaurantId: string, menuItemId?: string | null) {
  if (!menuItemId) return true;
  return !!(await db.menuItem.findFirst({ where: { id: menuItemId, outlet: { restaurantId } } }));
}

// POST — Naya reward
export async function POST(request: Request) {
  try {
    const g = await guard();
    if (g.error) return g.error;
    const parsed = rewardSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError(parsed.error.issues[0]?.message || "Invalid reward", 400);
    const r = parsed.data;
    if (!(await checkItem(g.ctx.restaurantId, r.menuItemId))) return jsonError("Menu item not found", 400);

    const same = await db.loyaltyReward.count({
      where: { restaurantId: g.ctx.restaurantId, stampsRequired: r.stampsRequired, isActive: true },
    });
    if (same > 0) return jsonError(`A reward at ${r.stampsRequired} stamps already exists`, 409);

    const reward = await db.loyaltyReward.create({
      data: {
        restaurantId: g.ctx.restaurantId,
        title: r.title,
        stampsRequired: r.stampsRequired,
        type: r.type,
        value: r.type === "FLAT" || r.type === "PERCENT" ? r.value : 0,
        maxDiscount: r.type === "PERCENT" ? r.maxDiscount ?? null : null,
        menuItemId: r.type === "FREE_ITEM" ? r.menuItemId : null,
      },
    });
    return NextResponse.json({ success: true, data: { id: reward.id } });
  } catch (error) {
    console.error("Create reward error:", error);
    return jsonError("Something went wrong", 500);
  }
}

// PATCH — Reward on/off
export async function PATCH(request: Request) {
  try {
    const g = await guard();
    if (g.error) return g.error;
    const { rewardId, isActive } = await request.json().catch(() => ({}));
    const reward = await db.loyaltyReward.findFirst({ where: { id: String(rewardId || ""), restaurantId: g.ctx.restaurantId } });
    if (!reward || typeof isActive !== "boolean") return jsonError("Reward not found", 404);

    if (!isActive) {
      const others = await db.loyaltyReward.count({
        where: { restaurantId: g.ctx.restaurantId, isActive: true, id: { not: reward.id } },
      });
      const program = await db.loyaltyProgram.findUnique({ where: { restaurantId: g.ctx.restaurantId } });
      if (others === 0 && program?.enabled) {
        return jsonError("Turn off the stamp card first, or add another reward", 400);
      }
    }

    await db.loyaltyReward.update({ where: { id: reward.id }, data: { isActive } });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Update reward error:", error);
    return jsonError("Something went wrong", 500);
  }
}

// DELETE — Reward hatao (purane redemptions ka record title ke saath rehta hai)
export async function DELETE(request: Request) {
  try {
    const g = await guard();
    if (g.error) return g.error;
    const rewardId = new URL(request.url).searchParams.get("rewardId") || "";
    const reward = await db.loyaltyReward.findFirst({ where: { id: rewardId, restaurantId: g.ctx.restaurantId } });
    if (!reward) return jsonError("Reward not found", 404);

    const others = await db.loyaltyReward.count({
      where: { restaurantId: g.ctx.restaurantId, isActive: true, id: { not: reward.id } },
    });
    const program = await db.loyaltyProgram.findUnique({ where: { restaurantId: g.ctx.restaurantId } });
    if (others === 0 && program?.enabled) {
      return jsonError("Turn off the stamp card first, or add another reward", 400);
    }

    await db.loyaltyReward.delete({ where: { id: reward.id } });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Delete reward error:", error);
    return jsonError("Something went wrong", 500);
  }
}
