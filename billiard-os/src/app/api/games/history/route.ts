import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { jsonError, requireAuth } from "@/lib/api";
import { todayKey } from "@/lib/time";
import { sessionView, gameInclude } from "@/lib/game";

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

// GET ?date=YYYY-MM-DD — us din (IST) ke khatam hue games + payment ka hisaab
export async function GET(request: Request) {
  try {
    const auth = await requireAuth("games");
    if (auth.error) return auth.error;
    const { ctx } = auth;

    const raw = new URL(request.url).searchParams.get("date") || "";
    const date = /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : todayKey();
    const from = new Date(new Date(`${date}T00:00:00Z`).getTime() - IST_OFFSET_MS);
    const to = new Date(from.getTime() + 86_400_000);

    const [games, paid] = await Promise.all([
      db.gameSession.findMany({
        where: { outletId: ctx.outletId, status: { in: ["CLOSED", "BILLING", "CANCELLED"] }, endedAt: { gte: from, lt: to } },
        include: { ...gameInclude, table: { select: { label: true } } },
        orderBy: { endedAt: "desc" },
        take: 300,
      }),
      db.gamePayment.findMany({
        where: { outletId: ctx.outletId, status: "PAID", paidAt: { gte: from, lt: to } },
        select: { amount: true, method: true, discount: true, tax: true, minTopUp: true },
      }),
    ]);

    const byMethod: Record<string, number> = {};
    let total = 0;
    let discount = 0;
    let tax = 0;
    for (const p of paid) {
      const amt = Number(p.amount);
      total += amt;
      discount += Number(p.discount);
      tax += Number(p.tax);
      byMethod[p.method] = (byMethod[p.method] ?? 0) + amt;
    }

    return NextResponse.json({
      success: true,
      data: {
        date,
        summary: {
          total: Math.round(total * 100) / 100,
          discount: Math.round(discount * 100) / 100,
          tax: Math.round(tax * 100) / 100,
          payments: paid.length,
          games: games.filter((g) => g.status === "CLOSED").length,
          byMethod,
        },
        games: games.map((g) => ({ ...sessionView(g), tableLabel: g.table.label })),
      },
    });
  } catch (error) {
    console.error("Game history error:", error);
    return jsonError("Something went wrong", 500);
  }
}
