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

    const [moves, sales] = await Promise.all([
      db.stockMove.findMany({
        where: { restaurantId: ctx.restaurantId, createdAt: { gte: since } },
        include: { stockItem: { select: { name: true, unit: true } } },
      }),
      db.order.aggregate({
        where: { restaurantId: ctx.restaurantId, createdAt: { gte: since }, status: { notIn: ["CANCELLED", "AWAITING_PAYMENT"] } },
        _sum: { subtotal: true },
      }),
    ]);

    const sum = (types: string[]) =>
      moves.filter((m) => types.includes(m.type)).reduce((s, m) => s + (m.type === "SALE_REVERSAL" ? -1 : 1) * Number(m.totalCost || 0), 0);
    const r2 = (n: number) => Math.round(n * 100) / 100;

    const usedCost = r2(sum(["SALE", "SALE_REVERSAL"]));
    const wastageCost = r2(sum(["WASTAGE"]));
    const purchaseCost = r2(sum(["PURCHASE"]));
    const salesTotal = r2(Number(sales._sum.subtotal || 0));

    // Item-wise kharch (recipe + kharab)
    const byItem = new Map<string, { name: string; unit: string; qty: number; cost: number }>();
    for (const m of moves.filter((x) => ["SALE", "SALE_REVERSAL", "WASTAGE"].includes(x.type))) {
      const row = byItem.get(m.stockItemId) || { name: m.stockItem.name, unit: m.stockItem.unit, qty: 0, cost: 0 };
      row.qty += -Number(m.qty);
      row.cost += (m.type === "SALE_REVERSAL" ? -1 : 1) * Number(m.totalCost || 0);
      byItem.set(m.stockItemId, row);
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
