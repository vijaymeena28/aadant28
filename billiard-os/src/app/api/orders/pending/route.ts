import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAuth, jsonError } from "@/lib/api";
import { canAccess } from "@/lib/permissions";
import { getRoundInfo } from "@/lib/order-rounds";
import { checkKitchenDelays } from "@/lib/kitchen-delay";
import { afterResponse } from "@/lib/after-response";

// GET — Bina response wale orders — har dashboard page 5 sec mein poll karta hai.
// data = IDs (ghanti ke liye), orders = chhoti details (naye order ka popup: table, items, payment ka tareeka)
export async function GET() {
  try {
    const auth = await requireAuth("orders");
    if (auth.error) return auth.error;
    const { ctx } = auth;

    const since = new Date(Date.now() - 12 * 60 * 60 * 1000);
    const orders = await db.order.findMany({
      where: {
        restaurantId: ctx.restaurantId,
        outletId: ctx.outletId,
        createdAt: { gte: since },
        OR: [
          { status: "NEW" },
          // UPI: customer ne paid bataya — owner ko verify karna hai
          { status: "AWAITING_PAYMENT", payment: { status: "CLAIMED" } },
        ],
      },
      select: {
        id: true,
        sessionId: true,
        orderNumber: true,
        status: true,
        total: true,
        paymentMode: true,
        paidOnline: true,
        createdAt: true,
        items: { select: { itemName: true, quantity: true } },
        session: { select: { table: { select: { label: true } }, customer: { select: { name: true } } } },
        // Pehli history row — changedBy ho toh staff ne New Order screen se banaya (popup nahi)
        statusHistory: { orderBy: { changedAt: "asc" }, take: 1, select: { changedBy: true } },
      },
      orderBy: { createdAt: "asc" },
      take: 100,
    });

    const [rounds, calls] = await Promise.all([
      getRoundInfo(orders),
      // Customer ne QR se Waiter / Paani / Bill maanga — staff ke "Done" tak
      db.tableCall.findMany({
        where: { restaurantId: ctx.restaurantId, outletId: ctx.outletId, status: "OPEN", createdAt: { gte: new Date(Date.now() - 2 * 3600_000) } },
        orderBy: { createdAt: "asc" },
        take: 30,
      }),
    ]);
    // Billiard — QR payment (accept baaki) / approval wala game: ghanti lagatar; QR se naya game: ek baar ki ghanti
    const seesGames = canAccess(ctx.role, "games");
    const [gameDues, gameRequests, gameStarts] = seesGames
      ? await Promise.all([
          // QR payment ki ghanti sirf unke paas jo accept kar sakte hain (owner / tick wala staff)
          ctx.gamePay
            ? db.gamePayment.findMany({ where: { outletId: ctx.outletId, status: "PENDING", createdAt: { gte: since } }, select: { id: true }, take: 50 })
            : Promise.resolve([] as { id: string }[]),
          db.gameSession.findMany({ where: { outletId: ctx.outletId, status: "PENDING", createdAt: { gte: since } }, select: { id: true }, take: 50 }),
          db.gameSession.findMany({
            where: { outletId: ctx.outletId, startedVia: "QR", createdAt: { gte: new Date(Date.now() - 10 * 60_000) } },
            select: { id: true },
            take: 50,
          }),
        ])
      : [[], [], []];

    const tables = calls.length
      ? await db.table.findMany({ where: { id: { in: Array.from(new Set(calls.map((c) => c.tableId))) } }, select: { id: true, label: true } })
      : [];

    // Der wale orders ka notification — response ke baad, polling dheemi na ho
    afterResponse(() => checkKitchenDelays(ctx.restaurantId));

    return NextResponse.json({
      success: true,
      data: orders.map((o) => o.id),
      canConfirm: canAccess(ctx.role, "billing"),
      gameAlerts: [...gameDues, ...gameRequests].map((g) => g.id),
      gameStarts: gameStarts.map((g) => g.id),
      orders: orders.map((o) => ({
        id: o.id,
        orderNumber: o.orderNumber,
        status: o.status,
        total: Number(o.total),
        paymentMode: o.paymentMode,
        paidOnline: o.paidOnline,
        createdAt: o.createdAt,
        tableLabel: o.session.table.label,
        customerName: o.session.customer?.name ?? null,
        items: o.items.map((i) => ({ name: i.itemName, quantity: i.quantity })),
        byStaff: !!o.statusHistory[0]?.changedBy,
        round: rounds.get(o.id)?.round ?? 1,
      })),
      calls: calls.map((c) => ({
        id: c.id,
        type: c.type,
        createdAt: c.createdAt,
        tableLabel: tables.find((t) => t.id === c.tableId)?.label ?? "?",
      })),
    });
  } catch (error) {
    console.error("Pending orders error:", error);
    return jsonError("Something went wrong", 500);
  }
}
