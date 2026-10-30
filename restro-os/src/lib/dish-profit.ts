import { db } from "@/lib/db";

// Har dish ka kharcha (recipe × stock ka average khareed rate), daam, munafa,
// aur since se ab tak kitni biki / kitna kamaya. Recipe na ho toh kharcha pata nahi — alag list.
export async function dishProfit(outletId: string, since: Date) {
  const [dishes, sold] = await Promise.all([
    db.menuItem.findMany({
      where: { outletId: outletId },
      select: { id: true, name: true, basePrice: true, category: { select: { name: true } } },
    }),
    // Is branch ki in dino ki bikri — dish ke hisaab se (cancel / payment baaki wale nahi)
    db.orderItem.groupBy({
      by: ["menuItemId"],
      where: { order: { outletId: outletId, createdAt: { gte: since }, status: { notIn: ["CANCELLED", "AWAITING_PAYMENT"] } } },
      _sum: { quantity: true, totalPrice: true },
    }),
  ]);
  const lines = await db.recipeLine.findMany({
    where: { menuItemId: { in: dishes.map((d) => d.id) } },
    select: { menuItemId: true, qty: true, stockItem: { select: { name: true, unit: true, avgCost: true } } },
  });

  const r2 = (n: number) => Math.round(n * 100) / 100;
  const recipeOf = new Map<string, typeof lines>();
  for (const l of lines) recipeOf.set(l.menuItemId, [...(recipeOf.get(l.menuItemId) ?? []), l]);
  const soldOf = new Map(sold.map((s) => [s.menuItemId, s._sum]));

  const rows = dishes.map((d) => {
    const recipe = recipeOf.get(d.id) ?? [];
    const price = Number(d.basePrice);
    // Ek plate ka kharcha — stock ka average khareed rate × recipe ki matra
    const cost = r2(recipe.reduce((n, l) => n + Number(l.qty) * Number(l.stockItem.avgCost), 0));
    // Kisi maal ka rate abhi 0 (khareed entry nahi) — kharcha adhoora
    const missingRate = recipe.some((l) => Number(l.stockItem.avgCost) <= 0);
    const s = soldOf.get(d.id);
    const qty = s?.quantity ?? 0;
    const revenue = r2(Number(s?.totalPrice ?? 0));
    const hasRecipe = recipe.length > 0;
    return {
      id: d.id,
      name: d.name,
      category: d.category.name,
      price,
      hasRecipe,
      missingRate,
      cost: hasRecipe ? cost : null,
      profit: hasRecipe ? r2(price - cost) : null,
      profitPct: hasRecipe && price > 0 ? Math.round(((price - cost) / price) * 1000) / 10 : null,
      recipe: recipe.map((l) => ({ name: l.stockItem.name, unit: l.stockItem.unit, qty: Number(l.qty), cost: r2(Number(l.qty) * Number(l.stockItem.avgCost)) })),
      sold: qty,
      revenue,
      // In dino ka asli kharcha / munafa (bikri ke daam se — half / full sab milake)
      totalCost: hasRecipe ? r2(cost * qty) : null,
      totalProfit: hasRecipe ? r2(revenue - cost * qty) : null,
    };
  });

  const costed = rows.filter((r) => r.hasRecipe);
  const revenue = r2(costed.reduce((n, r) => n + r.revenue, 0));
  const totalCost = r2(costed.reduce((n, r) => n + (r.totalCost ?? 0), 0));

  return {
    summary: {
      revenue,
      cost: totalCost,
      profit: r2(revenue - totalCost),
      foodCostPct: revenue > 0 ? Math.round((totalCost / revenue) * 1000) / 10 : null,
      dishes: rows.length,
      withRecipe: costed.length,
      // Bikri hui par recipe nahi — inka kharcha ginti mein nahi
      uncostedRevenue: r2(rows.filter((r) => !r.hasRecipe).reduce((n, r) => n + r.revenue, 0)),
    },
    // Sabse kam munafa % pehle (dhyan dene layak)
    rows: [...costed].sort((a, b) => (a.profitPct ?? 0) - (b.profitPct ?? 0)),
    noRecipe: rows.filter((r) => !r.hasRecipe).sort((a, b) => b.revenue - a.revenue).map((r) => ({ id: r.id, name: r.name, category: r.category, sold: r.sold, revenue: r.revenue })),
  };
}
