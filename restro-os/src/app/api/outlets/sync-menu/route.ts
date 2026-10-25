import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth, jsonError } from "@/lib/api";
import { clearMenuCache } from "@/lib/menu-cache";
import { applyMenuSync, planMenuSync, type BranchPlan } from "@/lib/menu-sync";

export const maxDuration = 60;

const schema = z.object({
  fromOutletId: z.string().min(1).max(100),
  toOutletIds: z.array(z.string().min(1).max(100)).min(1, "Pick at least one branch").max(20),
  prices: z.boolean().default(false),
  details: z.boolean().default(false),
  apply: z.boolean().default(false),
});

// Preview mein sirf gintiyan / naam — DB ke ops nahi
const view = (p: BranchPlan) => ({
  outletId: p.outletId,
  name: p.name,
  newCategories: p.newCategories,
  newDishes: p.newDishes,
  priceChanges: p.priceChanges.map(({ name, before, after }) => ({ name, before, after })),
  detailChanges: p.detailChanges,
  onlyHere: p.onlyHere,
});

// POST — ek branch ka menu baaki branches mein (preview: apply false; lagao: apply true). Sirf owner.
export async function POST(request: Request) {
  try {
    const auth = await requireAuth("settings");
    if (auth.error) return auth.error;
    if (auth.ctx.role !== "OWNER") return jsonError("Only the owner can send the menu to other branches", 403);
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError(parsed.error.issues[0]?.message || "Invalid request", 400);
    const { apply, ...o } = parsed.data;
    const opts = { ...o, restaurantId: auth.ctx.restaurantId };

    const result = apply ? await applyMenuSync(opts, auth.ctx.userId) : await planMenuSync(opts);
    if (!result) return jsonError("Branch not found", 404);
    if (apply) clearMenuCache(auth.ctx.restaurantId);
    return NextResponse.json({ success: true, data: { from: result.from.name, applied: apply, branches: result.plans.map(view) } });
  } catch (error) {
    console.error("Menu sync error:", error);
    return jsonError("Something went wrong", 500);
  }
}
