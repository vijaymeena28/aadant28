import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireAuth, jsonError } from "@/lib/api";
import { getTiers, visitsOf, tierFor } from "@/lib/loyalty-tiers";

// GET — levels + har level mein kitne customers
export async function GET() {
  try {
    const auth = await requireAuth("rewards");
    if (auth.error) return auth.error;
    const { restaurantId } = auth.ctx;
    const tiers = await getTiers(restaurantId);
    const counts: Record<string, number> = {};
    if (tiers.length) {
      const customers = await db.customer.findMany({ where: { restaurantId, totalOrders: { gt: 0 } }, select: { id: true }, take: 5000 });
      const visits = await visitsOf(customers.map((c) => c.id));
      for (const c of customers) {
        const t = tierFor(visits.get(c.id) ?? 0, tiers).current;
        if (t) counts[t.id] = (counts[t.id] ?? 0) + 1;
      }
    }
    return NextResponse.json({ success: true, data: tiers.map((t) => ({ ...t, members: counts[t.id] ?? 0 })) });
  } catch (error) {
    console.error("Tiers load error:", error);
    return jsonError("Something went wrong", 500);
  }
}

const schema = z.object({
  tiers: z
    .array(
      z.object({
        name: z.string().trim().min(2, "Give each level a name").max(30),
        minVisits: z.coerce.number().int().min(1, "Visits must be at least 1").max(1000),
        discountPercent: z.coerce.number().min(1, "Discount must be at least 1%").max(50, "Discount can be at most 50%"),
        maxDiscount: z.coerce.number().positive().nullable().optional(),
      })
    )
    .max(5, "Up to 5 levels"),
});

// PUT { tiers } — poori list badlo (khaali = levels band)
export async function PUT(request: Request) {
  try {
    const auth = await requireAuth("rewards");
    if (auth.error) return auth.error;
    const { restaurantId } = auth.ctx;
    // Level = har repeat customer ka discount — sirf owner / manager badle (cashier nahi, warna 1 visit = 50% off)
    if (!["OWNER", "MANAGER"].includes(auth.ctx.role)) return jsonError("Only the owner or manager can change the levels", 403);
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError(parsed.error.issues[0]?.message || "Invalid levels", 400);
    const tiers = parsed.data.tiers.slice().sort((a, b) => a.minVisits - b.minVisits);
    if (new Set(tiers.map((t) => t.minVisits)).size !== tiers.length) return jsonError("Two levels cannot need the same number of visits", 400);
    await db.$transaction([
      db.loyaltyTier.deleteMany({ where: { restaurantId } }),
      db.loyaltyTier.createMany({
        data: tiers.map((t) => ({ restaurantId, name: t.name, minVisits: t.minVisits, discountPercent: t.discountPercent, maxDiscount: t.maxDiscount ?? null })),
      }),
    ]);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Tiers save error:", error);
    return jsonError("Something went wrong", 500);
  }
}
