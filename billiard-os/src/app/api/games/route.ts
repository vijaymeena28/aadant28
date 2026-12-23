import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { jsonError, requireAuth } from "@/lib/api";
import { canAccess } from "@/lib/permissions";
import {
  addPlayers,
  approveGame,
  cancelGame,
  confirmPayment,
  confirmTillNow,
  GameError,
  previewTillNow,
  rejectPayment,
  removePlayer,
  resumePlayer,
  sessionView,
  settleGame,
  startGame,
  stopPlayers,
  writeOffPayment,
  gameInclude,
} from "@/lib/game";
import { ACTIVE_GAME_STATUSES, GAME_KIND_LABEL, MAX_PLAYERS } from "@/lib/game-calc";
import { startOfToday } from "@/lib/time";

// GET — Live board: is branch ki saari game tables + chal raha game + aaj ka collection
export async function GET() {
  try {
    const auth = await requireAuth("games");
    if (auth.error) return auth.error;
    const { ctx } = auth;

    const isOwner = ctx.role === "OWNER";
    const [tables, games, today, restaurant, dues, outlet, recent] = await Promise.all([
      db.table.findMany({
        where: { outletId: ctx.outletId, isActive: true, gameKind: { not: null } },
        select: {
          id: true,
          label: true,
          gameKind: true,
          gameRatePerHour: true,
          gameBasePlayers: true,
          gameExtraRate: true,
          gameCapFrom: true,
          gameCapRate: true,
          gameMinCharge: true,
          gameMode: true,
          gameFrameRate: true,
        },
        orderBy: { label: "asc" },
      }),
      db.gameSession.findMany({
        where: { outletId: ctx.outletId, status: { in: ACTIVE_GAME_STATUSES } },
        include: gameInclude,
      }),
      db.gamePayment.groupBy({
        by: ["method"],
        where: { outletId: ctx.outletId, status: "PAID", paidAt: { gte: startOfToday() } },
        _sum: { amount: true },
        _count: { _all: true },
      }),
      db.restaurant.findUnique({ where: { id: ctx.restaurantId }, select: { gameNeedsApproval: true, currency: true } }),
      // QR se aaye payment (owner ka OK baaki) + nahi mila paisa (baad mein lena) — table free hone ke baad bhi yahin dikhte
      db.gamePayment.findMany({
        where: { outletId: ctx.outletId, status: { in: ["PENDING", "UNPAID"] } },
        select: {
          id: true,
          status: true,
          amount: true,
          method: true,
          payerName: true,
          createdAt: true,
          session: { select: { id: true, number: true, table: { select: { label: true } } } },
          players: { select: { id: true, name: true }, orderBy: { joinedAt: "asc" } },
        },
        orderBy: { createdAt: "asc" },
        take: 200,
      }),
      db.outlet.findUnique({ where: { id: ctx.outletId }, select: { staffSeeSales: true } }),
      // Aaj har table ka aakhri khatam game — "Next frame" mein wahi players pehle se bhare
      db.gameSession.findMany({
        where: { outletId: ctx.outletId, status: { in: ["CLOSED", "BILLING"] }, endedAt: { gte: startOfToday() } },
        select: { tableId: true, players: { select: { name: true }, orderBy: [{ joinedAt: "asc" }, { createdAt: "asc" }] } },
        orderBy: { endedAt: "desc" },
        take: 300,
      }),
    ]);
    // Aaj ka sale — owner ko hamesha; staff ko tabhi jab owner ne branch ki setting mein haan kiya ho
    const showSales = isOwner || !!outlet?.staffSeeSales;
    const lastNames = new Map<string, string[]>();
    for (const g of recent) {
      if (!lastNames.has(g.tableId)) lastNames.set(g.tableId, g.players.map((p) => (p.name && !/^Player \d+$/.test(p.name) ? p.name : "")));
    }

    // Food — table pe khula khane ka bill (DiningSession) kitna chal raha hai
    const food = await db.diningSession.findMany({
      where: { outletId: ctx.outletId, status: "ACTIVE", tableId: { in: tables.map((t) => t.id) } },
      select: { tableId: true, orders: { where: { status: { notIn: ["CANCELLED", "AWAITING_PAYMENT"] } }, select: { total: true } } },
    });
    const foodByTable = new Map(food.map((f) => [f.tableId, f.orders.reduce((a, o) => a + Number(o.total), 0)]));

    const now = new Date();
    const gameByTable = new Map(games.map((g) => [g.tableId, sessionView(g, now)]));

    // QR payment — "abhi tak ka bill" kitna banta (customer ke band karne ke baad ka time bhi). Chhote button ke liye.
    const pendingIds = [...new Set(dues.filter((d) => d.status === "PENDING").map((d) => d.session.id))];
    const missing = pendingIds.filter((id) => !games.some((g) => g.id === id));
    const billing = missing.length ? await db.gameSession.findMany({ where: { id: { in: missing }, outletId: ctx.outletId }, include: gameInclude }) : [];
    const busyTables = new Set(games.map((g) => g.tableId));
    const tillNowOf = new Map<string, { amount: number; extraMinutes: number }>();
    for (const d of dues) {
      if (d.status !== "PENDING") continue;
      const row = games.find((g) => g.id === d.session.id) ?? billing.find((g) => g.id === d.session.id);
      // Sab ne pay bola, table free hui aur naya game chal raha hai — ab extra time nahi jod sakte
      if (!row || (row.status === "BILLING" && busyTables.has(row.tableId))) continue;
      const p = previewTillNow(row, d.id, now);
      if (p && p.extraMinutes >= 1 && p.amount > Number(d.amount)) tillNowOf.set(d.id, p);
    }
    return NextResponse.json({
      success: true,
      data: {
        canSetup: canAccess(ctx.role, "tables"),
        canDiscount: ctx.role === "OWNER" || ctx.role === "MANAGER",
        isOwner,
        // QR payment accept kar sakta hai (owner / tick wala staff)
        canTakePay: ctx.gamePay,
        showSales,
        currency: restaurant?.currency ?? "INR",
        needsApproval: !!restaurant?.gameNeedsApproval,
        maxPlayers: MAX_PLAYERS,
        tables: tables.map((t) => ({
          id: t.id,
          label: t.label,
          kind: t.gameKind,
          kindLabel: GAME_KIND_LABEL[t.gameKind!] ?? "Game",
          ratePerHour: Number(t.gameRatePerHour ?? 0),
          basePlayers: t.gameBasePlayers,
          extraRate: Number(t.gameExtraRate),
          capFrom: t.gameCapFrom,
          capRate: t.gameCapRate == null ? null : Number(t.gameCapRate),
          minCharge: Number(t.gameMinCharge),
          mode: t.gameMode,
          frameRate: t.gameFrameRate == null ? null : Number(t.gameFrameRate),
          lastNames: lastNames.get(t.id) ?? null,
          foodTotal: foodByTable.get(t.id) ?? 0,
          game: gameByTable.get(t.id) ?? null,
        })),
        dues: dues.map((d) => ({
          id: d.id,
          status: d.status,
          amount: Number(d.amount),
          method: d.method,
          payerName: d.payerName,
          createdAt: d.createdAt.toISOString(),
          gameId: d.session.id,
          gameNumber: d.session.number,
          tableLabel: d.session.table.label,
          players: d.players.map((p) => p.name ?? "Player"),
          playerIds: d.players.map((p) => p.id),
          tillNow: tillNowOf.get(d.id) ?? null,
        })),
        today: showSales
          ? {
              total: today.reduce((a, r) => a + Number(r._sum.amount ?? 0), 0),
              byMethod: today.map((r) => ({ method: r.method, amount: Number(r._sum.amount ?? 0), count: r._count._all })),
            }
          : null,
        serverTime: now.toISOString(),
      },
    });
  } catch (error) {
    console.error("Games board error:", error);
    return jsonError("Something went wrong", 500);
  }
}

const id = z.string().uuid();
const names = z.array(z.string().max(40).nullable()).min(1).max(MAX_PLAYERS);
const method = z.enum(["CASH", "UPI", "CARD"]);
// Kaun dega (haarne wala / doubles mein dono) — naam khaali tha toh yahin bhar do
const payers = z.array(z.object({ playerId: id, name: z.string().trim().max(40).optional() })).max(MAX_PLAYERS).optional();
const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("start"), tableId: id, names }),
  z.object({ action: z.literal("approve"), gameId: id }),
  z.object({ action: z.literal("add"), gameId: id, names }),
  z.object({ action: z.literal("stop"), gameId: id, playerIds: z.array(id).min(1) }),
  z.object({ action: z.literal("remove"), gameId: id, playerId: id }),
  z.object({ action: z.literal("resume"), gameId: id, playerId: id }),
  z.object({ action: z.literal("cancel"), gameId: id }),
  z.object({
    action: z.literal("settle"),
    gameId: id,
    playerIds: z.union([z.literal("ALL"), z.array(id).min(1)]),
    method: z.enum(["CASH", "UPI", "CARD", "CREDIT"]),
    discount: z.number().min(0).max(1_000_000).optional(),
    payers,
  }),
  z.object({ action: z.literal("confirm"), paymentId: id, method: method.optional() }),
  // QR payment — customer ke band karne ke baad ka time bhi jodo (abhi tak ka bill)
  z.object({ action: z.literal("confirmNow"), paymentId: id }),
  z.object({ action: z.literal("reject"), paymentId: id }),
  z.object({ action: z.literal("writeoff"), paymentId: id }),
]);

// Udhaar chhod do — sirf owner. QR payment accept / nahi mila / extra time: owner + jis staff ko owner ne tick diya
// (udhaar ka "Collected" sirf owner — confirmPayment mein check).
const OWNER_ACTIONS = ["writeoff"];
const PAY_ACTIONS = ["confirm", "reject", "confirmNow"];

// POST — game ke saare kaam (action se)
export async function POST(request: Request) {
  try {
    const auth = await requireAuth("games");
    if (auth.error) return auth.error;
    const { ctx } = auth;

    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError("Invalid request", 400);
    const body = parsed.data;
    const outletId = ctx.outletId;
    const canDiscount = ctx.role === "OWNER" || ctx.role === "MANAGER";
    const isOwner = ctx.role === "OWNER";
    if (OWNER_ACTIONS.includes(body.action) && !isOwner) return jsonError("Only the owner can write off money", 403);
    if (PAY_ACTIONS.includes(body.action) && !ctx.gamePay) return jsonError("The owner has not given you access to take game payments", 403);
    const audit = (action: string, entity: string, entityId: string, details: Record<string, string | number | null>) =>
      db.auditLog.create({ data: { userId: ctx.userId, restaurantId: ctx.restaurantId, action, entity, entityId, details } });

    let game;
    switch (body.action) {
      case "start":
        game = await startGame({ tableId: body.tableId, outletId, names: body.names, via: "STAFF", needsApproval: false });
        break;
      case "approve":
        game = await approveGame(body.gameId, outletId);
        break;
      case "add":
        game = await addPlayers(body.gameId, outletId, body.names, "STAFF");
        break;
      case "stop":
        game = await stopPlayers(body.gameId, outletId, body.playerIds);
        break;
      case "remove": {
        const r = await removePlayer(body.gameId, outletId, body.playerId, isOwner);
        game = r.game;
        await audit("GAME_PLAYER_REMOVED", "GameSession", game.id, { number: game.number, player: r.removed.name, minutes: r.removed.minutes });
        break;
      }
      case "resume":
        game = await resumePlayer(body.gameId, outletId, body.playerId);
        break;
      case "cancel":
        game = await cancelGame(body.gameId, outletId, isOwner);
        await audit("GAME_CANCELLED", "GameSession", game.id, { number: game.number });
        break;
      case "settle": {
        if (body.discount && !canDiscount) return jsonError("Only the owner or manager can give a discount", 403);
        const result = await settleGame({
          sessionId: body.gameId,
          outletId,
          playerIds: body.playerIds,
          method: body.method,
          via: "STAFF",
          discount: body.discount,
          staffId: ctx.userId,
          payers: body.payers,
        });
        game = result.game;
        if (body.discount) {
          await audit("GAME_DISCOUNT", "GamePayment", result.paymentId, { discount: body.discount });
        }
        if (body.method === "CREDIT") {
          const who = game.payments.filter((p) => p.status === "UNPAID" && p.method === "CREDIT").at(-1)?.payerName ?? null;
          await audit("GAME_CREDIT", "GamePayment", result.paymentId, { number: game.number, amount: result.amount, payer: who });
        }
        return NextResponse.json({ success: true, data: { game: sessionView(game), paymentId: result.paymentId } });
      }
      case "confirm":
        game = await confirmPayment(body.paymentId, outletId, ctx.userId, body.method, isOwner);
        break;
      case "confirmNow": {
        const r = await confirmTillNow(body.paymentId, outletId, ctx.userId);
        game = r.game;
        await audit("GAME_EXTRA_TIME", "GamePayment", r.paymentId, { number: game.number, before: r.before, after: r.amount, extraMinutes: r.extraMinutes });
        break;
      }
      case "reject":
        game = await rejectPayment(body.paymentId, outletId);
        await audit("GAME_PAYMENT_NOT_RECEIVED", "GamePayment", body.paymentId, { number: game.number });
        break;
      case "writeoff": {
        const r = await writeOffPayment(body.paymentId, outletId);
        game = r.game;
        await audit("GAME_WRITE_OFF", "GamePayment", body.paymentId, { number: game.number, amount: r.amount });
        break;
      }
    }
    return NextResponse.json({ success: true, data: { game: sessionView(game) } });
  } catch (error) {
    if (error instanceof GameError) return jsonError(error.message, error.status);
    console.error("Game action error:", error);
    return jsonError("Something went wrong", 500);
  }
}
