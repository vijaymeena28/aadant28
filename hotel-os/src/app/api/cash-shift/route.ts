import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { jsonError, requireAuth } from "@/lib/api";
import { canAccess } from "@/lib/permissions";
import { money } from "@/lib/hotel";

// Cash drawer — har property mein ek waqt ek shift. Shift ke dauran aaye saare payment (cash / UPI / card / online) apne aap.
// Band karte waqt gina hua cash — system ke hisaab se kam / zyada owner ko dikhe.

async function shiftTotals(outletId: string, from: Date, to?: Date | null) {
  const rows = await db.bookingPayment.findMany({
    where: { createdAt: { gte: from, ...(to ? { lte: to } : {}) }, booking: { outletId } },
    select: { amount: true, method: true },
  });
  const totals: Record<string, number> = { CASH: 0, UPI: 0, CARD: 0, ONLINE: 0, OTHER: 0 };
  for (const r of rows) totals[r.method] = money((totals[r.method] ?? 0) + Number(r.amount));
  return { totals, count: rows.length };
}

async function names(ids: (string | null)[]) {
  const list = await db.user.findMany({ where: { id: { in: ids.filter((x): x is string => !!x) } }, select: { id: true, name: true } });
  return (id: string | null) => list.find((u) => u.id === id)?.name ?? "";
}

export async function GET() {
  try {
    const auth = await requireAuth("cash");
    if (auth.error) return auth.error;
    const { ctx } = auth;

    const [open, history] = await Promise.all([
      db.cashShift.findFirst({ where: { outletId: ctx.outletId, status: "OPEN" } }),
      db.cashShift.findMany({ where: { outletId: ctx.outletId, status: "CLOSED" }, orderBy: { closedAt: "desc" }, take: 30 }),
    ]);
    const name = await names([open?.openedById ?? null, ...history.flatMap((h) => [h.openedById, h.closedById])]);

    let current = null;
    if (open) {
      const { totals, count } = await shiftTotals(ctx.outletId, open.openedAt);
      current = {
        id: open.id,
        openedAt: open.openedAt,
        openedBy: name(open.openedById),
        openingCash: Number(open.openingCash),
        totals,
        payments: count,
        expectedCash: money(Number(open.openingCash) + totals.CASH),
      };
    }

    return NextResponse.json({
      success: true,
      data: {
        // Accounts desk — sirf dekhna (shift shuru / band front desk karta hai)
        readOnly: !canAccess(ctx.role, "frontdesk"),
        current,
        history: history.map((h) => {
          const expected = Number(h.expectedCash ?? 0);
          const counted = Number(h.countedCash ?? 0);
          return {
            id: h.id,
            openedAt: h.openedAt,
            closedAt: h.closedAt,
            openedBy: name(h.openedById),
            closedBy: name(h.closedById),
            openingCash: Number(h.openingCash),
            totals: h.totals,
            expectedCash: expected,
            countedCash: counted,
            difference: money(counted - expected),
            note: h.note,
          };
        }),
      },
    });
  } catch (error) {
    console.error("Cash shift error:", error);
    return jsonError("Something went wrong", 500);
  }
}

// Shift shuru — drawer mein abhi kitna cash
export async function POST(request: Request) {
  try {
    const auth = await requireAuth("frontdesk");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const parsed = z.object({ openingCash: z.coerce.number().min(0).max(10000000) }).safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError("Enter the cash in the drawer", 400);

    const open = await db.cashShift.findFirst({ where: { outletId: ctx.outletId, status: "OPEN" }, select: { id: true } });
    if (open) return jsonError("A shift is already open. Close it first.", 409);
    await db.cashShift.create({
      data: { restaurantId: ctx.restaurantId, outletId: ctx.outletId, openedById: ctx.userId, openingCash: parsed.data.openingCash },
    });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Open shift error:", error);
    return jsonError("Something went wrong", 500);
  }
}

// Shift band — gina hua cash
export async function PATCH(request: Request) {
  try {
    const auth = await requireAuth("frontdesk");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const parsed = z
      .object({ countedCash: z.coerce.number().min(0).max(10000000), note: z.string().trim().max(300).optional() })
      .safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError("Enter the cash you counted", 400);

    const open = await db.cashShift.findFirst({ where: { outletId: ctx.outletId, status: "OPEN" } });
    if (!open) return jsonError("No shift is open", 400);
    const closedAt = new Date();
    const { totals } = await shiftTotals(ctx.outletId, open.openedAt, closedAt);
    const expected = money(Number(open.openingCash) + totals.CASH);

    const { count } = await db.cashShift.updateMany({
      where: { id: open.id, status: "OPEN" },
      data: {
        status: "CLOSED",
        closedById: ctx.userId,
        closedAt,
        expectedCash: expected,
        countedCash: parsed.data.countedCash,
        totals,
        note: parsed.data.note || null,
      },
    });
    if (!count) return jsonError("This shift was already closed", 409);
    return NextResponse.json({ success: true, data: { expected, difference: money(parsed.data.countedCash - expected) } });
  } catch (error) {
    console.error("Close shift error:", error);
    return jsonError("Something went wrong", 500);
  }
}
