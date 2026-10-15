import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireAuth, jsonError } from "@/lib/api";
import { getInventorySettings, isLow, INVENTORY_MANAGERS as MANAGERS } from "@/lib/inventory";



// GET — Stock list + suppliers + settings
export async function GET() {
  try {
    const auth = await requireAuth("inventory");
    if (auth.error) return auth.error;
    const { ctx } = auth;

    const [settings, items, suppliers] = await Promise.all([
      getInventorySettings(ctx.restaurantId),
      db.stockItem.findMany({ where: { restaurantId: ctx.restaurantId, isActive: true }, orderBy: [{ category: "asc" }, { name: "asc" }] }),
      db.supplier.findMany({ where: { restaurantId: ctx.restaurantId, isActive: true }, orderBy: { name: "asc" } }),
    ]);

    const list = items.map((i) => ({
      id: i.id,
      name: i.name,
      unit: i.unit,
      category: i.category,
      currentQty: Number(i.currentQty),
      lowStockLevel: Number(i.lowStockLevel),
      avgCost: Number(i.avgCost),
      value: Math.round(Number(i.currentQty) * Number(i.avgCost) * 100) / 100,
      supplierId: i.supplierId,
      low: isLow(i),
    }));

    return NextResponse.json({
      success: true,
      data: {
        canManage: MANAGERS.includes(ctx.role),
        settings,
        items: list,
        suppliers: suppliers.map((s) => ({ id: s.id, name: s.name, phone: s.phone, notes: s.notes })),
        stockValue: Math.round(list.reduce((s, i) => s + Math.max(i.value, 0), 0) * 100) / 100,
        lowCount: list.filter((i) => i.low).length,
      },
    });
  } catch (error) {
    console.error("Get inventory error:", error);
    return jsonError("Something went wrong", 500);
  }
}

const settingsSchema = z.object({
  autoDeduct: z.boolean().optional(),
  deductAt: z.enum(["KITCHEN", "BILL"]).optional(),
});

// PATCH — Owner ke switch: recipe se auto ghatao ON/OFF, kab ghatao
export async function PATCH(request: Request) {
  try {
    const auth = await requireAuth("inventory");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    if (!MANAGERS.includes(ctx.role)) return jsonError("Only the owner or manager can change inventory settings", 403);

    const parsed = settingsSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError("Invalid settings", 400);

    await db.inventorySettings.upsert({
      where: { restaurantId: ctx.restaurantId },
      update: parsed.data,
      create: { restaurantId: ctx.restaurantId, ...parsed.data },
    });
    return NextResponse.json({ success: true, data: await getInventorySettings(ctx.restaurantId) });
  } catch (error) {
    console.error("Update inventory settings error:", error);
    return jsonError("Something went wrong", 500);
  }
}
