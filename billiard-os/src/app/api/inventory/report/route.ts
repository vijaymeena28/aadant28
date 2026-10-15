import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAuth, jsonError } from "@/lib/api";
import { INVENTORY_MANAGERS } from "@/lib/inventory";
import { startOfToday } from "@/lib/time";

// GET ?range=today|7d|month — Kharch, food cost %, purchases
export async function GET(request: Request) {
  try {
    const auth = await requireAuth("inventory");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    if (!INVENTORY_MANAGERS.includes(ctx.role)) return jsonError("Only the owner or manager can see reports", 403);

    const range = new URL(request.url).searchParams.get("range") || "7d";
    const today = startOfToday();
    const since =
      range === "today" ? today : range === "month" ? new Date(today.getTime() - 29 * 86400000) : new Date(today.getTime() - 6 * 86400000);

    // DB mein hi item + type ke hisaab se jod — pehle mahine bhar ki har entry server pe aati thi
    const [groups, sales] = await Promise.all([
      db.stockMove.groupBy({
        by: ["stockItemId", "type"],
        where: { restaurantId: ctx.restaurantId, createdAt: { gte: since } },
        _sum: { qty: true, totalCost: true },
      }),
      db.order.aggregate({
        where: { restaurantId: ctx.restaurantId, createdAt: { gte: since }, status: { notIn: ["CANCELLED", "AWAITING_PAYMENT"] } },
        _sum: { subtotal: true },
      }),
    ]);

    const signedCost = (g: (typeof groups)[number]) =>
      (g.type === "SALE_REVERSAL" ? -1 : 1) * Number(g._sum.totalCost || 0);
    const sum = (types: string[]) => groups.filter((g) => types.includes(g.type)).reduce((s, g) => s + signedCost(g), 0);
    const r2 = (n: number) => Math.round(n * 100) / 100;

    const usedCost = r2(sum(["SALE", "SALE_REVERSAL"]));
    const wastageCost = r2(sum(["WASTAGE"]));
    const purchaseCost = r2(sum(["PURCHASE"]));
    const salesTotal = r2(Number(sales._sum.subtotal || 0));

    // Item-wise kharch (recipe + kharab)
    const usage = groups.filter((g) => ["SALE", "SALE_REVERSAL", "WASTAGE"].includes(g.type));
    const items = await db.stockItem.findMany({
      where: { id: { in: Array.from(new Set(usage.map((g) => g.stockItemId))) } },
      select: { id: true, name: true, unit: true },
    });
    const itemInfo = new Map(items.map((i) => [i.id, i]));
    const byItem = new Map<string, { name: string; unit: string; qty: number; cost: number }>();
    for (const g of usage) {
      const info = itemInfo.get(g.stockItemId);
      const row = byItem.get(g.stockItemId) || { name: info?.name ?? "", unit: info?.unit ?? "", qty: 0, cost: 0 };
      row.qty += -Number(g._sum.qty || 0);
      row.cost += signedCost(g);
      byItem.set(g.stockItemId, row);
    }

    return NextResponse.json({
      success: true,
      data: {
        range,
        salesTotal,
        usedCost,
        wastageCost,
        purchaseCost,
        foodCostPct: salesTotal > 0 && usedCost > 0 ? Math.round((usedCost / salesTotal) * 1000) / 10 : null,
        topUsed: Array.from(byItem.values())
          .map((r) => ({ ...r, qty: Math.round(r.qty * 1000) / 1000, cost: r2(r.cost) }))
          .filter((r) => r.qty > 0)
          .sort((a, b) => b.cost - a.cost)
          .slice(0, 15),
      },
    });
  } catch (error) {
    console.error("Inventory report error:", error);
    return jsonError("Something went wrong", 500);
  }
}
