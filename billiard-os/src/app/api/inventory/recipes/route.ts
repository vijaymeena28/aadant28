import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireAuth, jsonError, getOutlet } from "@/lib/api";
import { INVENTORY_MANAGERS } from "@/lib/inventory";

// GET — Saare menu items + unki recipe (kitna maal lagta hai) + ek plate ki laagat
export async function GET() {
  try {
    const auth = await requireAuth("inventory");
    if (auth.error) return auth.error;
    const { ctx } = auth;

    const outlet = await getOutlet(ctx.restaurantId, ctx.outletId);
    if (!outlet) return NextResponse.json({ success: true, data: [] });

    const items = await db.menuItem.findMany({
      where: { outletId: outlet.id },
      include: { category: { select: { name: true } } },
      orderBy: [{ category: { sortOrder: "asc" } }, { sortOrder: "asc" }],
    });
    const lines = await db.recipeLine.findMany({
      where: { menuItemId: { in: items.map((i) => i.id) } },
      include: { stockItem: { select: { name: true, unit: true, avgCost: true, isActive: true } } },
    });

    return NextResponse.json({
      success: true,
      data: items.map((i) => {
        const mine = lines.filter((l) => l.menuItemId === i.id && l.stockItem.isActive);
        const cost = mine.reduce((s, l) => s + Number(l.qty) * Number(l.stockItem.avgCost), 0);
        const price = Number(i.basePrice);
        return {
          menuItemId: i.id,
          name: i.name,
          category: i.category.name,
          price,
          lines: mine.map((l) => ({ stockItemId: l.stockItemId, name: l.stockItem.name, unit: l.stockItem.unit, qty: Number(l.qty) })),
          plateCost: Math.round(cost * 100) / 100,
          foodCostPct: price > 0 && cost > 0 ? Math.round((cost / price) * 1000) / 10 : null,
        };
      }),
    });
  } catch (error) {
    console.error("Get recipes error:", error);
    return jsonError("Something went wrong", 500);
  }
}

const putSchema = z.object({
  menuItemId: z.string().min(1),
  lines: z
    .array(z.object({ stockItemId: z.string().min(1), qty: z.number().positive("Quantity must be more than 0").max(100000) }))
    .max(50),
});

// PUT — Ek menu item ki poori recipe replace
export async function PUT(request: Request) {
  try {
    const auth = await requireAuth("inventory");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    if (!INVENTORY_MANAGERS.includes(ctx.role)) return jsonError("Only the owner or manager can change recipes", 403);

    const parsed = putSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError(parsed.error.issues[0]?.message || "Invalid recipe", 400);
    const { menuItemId, lines } = parsed.data;

    const menuItem = await db.menuItem.findFirst({ where: { id: menuItemId, outlet: { restaurantId: ctx.restaurantId } } });
    if (!menuItem) return jsonError("Menu item not found", 404);
    const stockIds = Array.from(new Set(lines.map((l) => l.stockItemId)));
    const valid = await db.stockItem.count({ where: { id: { in: stockIds }, restaurantId: ctx.restaurantId, isActive: true } });
    if (valid !== stockIds.length) return jsonError("Some stock items were not found", 400);

    await db.$transaction([
      db.recipeLine.deleteMany({ where: { menuItemId } }),
      db.recipeLine.createMany({
        data: stockIds.map((id) => ({
          menuItemId,
          stockItemId: id,
          qty: lines.filter((l) => l.stockItemId === id).reduce((s, l) => s + l.qty, 0),
        })),
      }),
    ]);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Save recipe error:", error);
    return jsonError("Something went wrong", 500);
  }
}
