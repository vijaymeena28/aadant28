import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { jsonError, requireAuth } from "@/lib/api";
import { todayKey } from "@/lib/time";
import { sessionView, gameInclude } from "@/lib/game";
import type { GameView } from "@/lib/game-calc";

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

    const [games, paid, outlet] = await Promise.all([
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
      db.outlet.findUnique({ where: { id: ctx.outletId }, select: { staffSeeSales: true } }),
    ]);
    // Paisa — owner ko hamesha, staff ko tabhi jab owner ne haan kiya ho (warna server bhejta hi nahi)
    const showSales = ctx.role === "OWNER" || !!outlet?.staffSeeSales;
    const views = games.map((g) => ({ ...sessionView(g), tableLabel: g.table.label }));

    // Har table ka din — kitne game / frame, kitne cancel, kitna bana, mila, udhaar (hera-pheri pakadne ke liye)
    const byTable = new Map<string, { table: string; games: number; frames: number; cancelled: number; minutes: number; billed: number; paid: number; credit: number }>();
    for (const g of views) {
      const row = byTable.get(g.tableLabel) ?? { table: g.tableLabel, games: 0, frames: 0, cancelled: 0, minutes: 0, billed: 0, paid: 0, credit: 0 };
      if (g.status === "CANCELLED") row.cancelled++;
      else {
        row.games++;
        if (g.mode === "FRAME") row.frames++;
        row.minutes += g.players.reduce((a, p) => Math.max(a, p.minutes), 0);
        for (const pay of g.payments) {
          if (pay.status === "WRITTEN_OFF") continue;
          row.billed += pay.amount;
          if (pay.status === "PAID") row.paid += pay.amount;
          if (pay.status === "UNPAID") row.credit += pay.amount;
        }
      }
      byTable.set(g.tableLabel, row);
    }
    const r2 = (n: number) => Math.round(n * 100) / 100;
    const tables = [...byTable.values()]
      .sort((a, b) => a.table.localeCompare(b.table, undefined, { numeric: true }))
      .map((t) => (showSales ? { ...t, billed: r2(t.billed), paid: r2(t.paid), credit: r2(t.credit) } : { ...t, billed: null, paid: null, credit: null }));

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
        showSales,
        tables,
        summary: !showSales ? null : {
          total: Math.round(total * 100) / 100,
          discount: Math.round(discount * 100) / 100,
          tax: Math.round(tax * 100) / 100,
          payments: paid.length,
          games: games.filter((g) => g.status === "CLOSED").length,
          byMethod,
          credit: r2(tables.reduce((a, t) => a + (t.credit ?? 0), 0)),
        },
        games: showSales ? views : views.map(hideMoney),
      },
    });
  } catch (error) {
    console.error("Game history error:", error);
    return jsonError("Something went wrong", 500);
  }
}

// Staff ko sale nahi dikhana — game ki detail (kaun, kab, kitni der) rehti hai, paisa hata do
function hideMoney<T extends GameView>(g: T): T {
  return {
    ...g,
    players: g.players.map((p) => ({ ...p, amount: 0 })),
    payments: g.payments.map((p) => ({ ...p, playAmount: 0, minTopUp: 0, discount: 0, tax: 0, amount: 0 })),
    playTotal: 0,
    dueNow: 0,
    topUpNow: 0,
    paidTotal: 0,
  };
}
