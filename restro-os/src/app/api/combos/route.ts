import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireAuth, jsonError, getOutlet } from "@/lib/api";
import { clearMenuCache } from "@/lib/menu-cache";
import { comboPartsText, getComboIdeas } from "@/lib/combos";

// GET — data se combo sujhav (Insights page)
export async function GET() {
  try {
    const auth = await requireAuth("insights");
    if (auth.error) return auth.error;
    const outlet = await getOutlet(auth.ctx.restaurantId, auth.ctx.outletId);
    if (!outlet) return jsonError("Outlet not found", 404);
    return NextResponse.json({ success: true, data: await getComboIdeas(auth.ctx.restaurantId, outlet.id) });
  } catch (error) {
    console.error("Combo ideas error:", error);
    return jsonError("Something went wrong", 500);
  }
}

const schema = z.object({
  name: z.string().trim().min(2, "Give the combo a name").max(80),
  price: z.coerce.number().positive("Price must be more than 0").max(100000),
  parts: z
    .array(z.object({ menuItemId: z.string().min(1).max(100), qty: z.number().int().min(1).max(10) }))
    .min(2, "A combo needs at least 2 dishes")
    .max(6),
});

// POST — combo menu mein banao: "Combos" category, andar ki dishes ki recipe bhi (stock sahi ghate)
export async function POST(request: Request) {
  try {
    const auth = await requireAuth("insights");
    if (auth.error) return auth.error;
    const { restaurantId } = auth.ctx;
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError(parsed.error.issues[0]?.message || "Invalid combo", 400);
    const outlet = await getOutlet(restaurantId, auth.ctx.outletId);
    if (!outlet) return jsonError("Outlet not found", 404);

    const ids = parsed.data.parts.map((p) => p.menuItemId);
    const items = await db.menuItem.findMany({
      where: { id: { in: ids }, outletId: outlet.id },
      select: { id: true, name: true, basePrice: true, foodType: true },
    });
    if (items.length !== new Set(ids).size) return jsonError("Some dishes are no longer on the menu", 400);

    const parts = parsed.data.parts.map((p) => {
      const m = items.find((i) => i.id === p.menuItemId)!;
      return { menuItemId: m.id, name: m.name, qty: p.qty, price: Number(m.basePrice) };
    });
    // Ek bhi non-veg ho toh combo non-veg (warna egg / veg)
    const foodType = items.some((i) => i.foodType === "NON_VEG") ? "NON_VEG" : items.some((i) => i.foodType === "EGG") ? "EGG" : "VEG";

    const combo = await db.$transaction(async (tx) => {
      let category = await tx.menuCategory.findFirst({ where: { outletId: outlet.id, name: "Combos" } });
      if (!category) {
        category = await tx.menuCategory.create({ data: { outletId: outlet.id, name: "Combos", nameHi: "कॉम्बो", sortOrder: -1 } });
      } else if (!category.isActive) {
        category = await tx.menuCategory.update({ where: { id: category.id }, data: { isActive: true } });
      }
      const item = await tx.menuItem.create({
        data: {
          outletId: outlet.id,
          categoryId: category.id,
          name: parsed.data.name,
          description: comboPartsText(parts),
          basePrice: parsed.data.price,
          foodType,
          comboOf: parts,
        },
      });
      // Recipe — andar ki dishes ki recipe × qty jodo
      const lines = await tx.recipeLine.findMany({ where: { menuItemId: { in: ids } } });
      const totals = new Map<string, number>();
      for (const l of lines) {
        const q = parts.find((p) => p.menuItemId === l.menuItemId)?.qty ?? 1;
        totals.set(l.stockItemId, (totals.get(l.stockItemId) ?? 0) + Number(l.qty) * q);
      }
      if (totals.size) {
        await tx.recipeLine.createMany({ data: Array.from(totals, ([stockItemId, qty]) => ({ menuItemId: item.id, stockItemId, qty })) });
      }
      return item;
    });

    clearMenuCache(restaurantId);
    return NextResponse.json({ success: true, data: { id: combo.id } });
  } catch (error) {
    console.error("Combo create error:", error);
    return jsonError("Something went wrong", 500);
  }
}
