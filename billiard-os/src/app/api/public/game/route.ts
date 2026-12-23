import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { jsonError } from "@/lib/api";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { notifyRestaurant } from "@/lib/push";
import { afterResponse } from "@/lib/after-response";
import { outletHasAccess } from "@/lib/subscription";
import { outletRef } from "@/lib/outlets";
import { getPaymentSettings, upiPaymentInfo } from "@/lib/payments";
import { activeGame, addPlayers, GameError, isGameTable, sessionView, settleGame, startGame } from "@/lib/game";
import { CURRENCY_SYMBOL, GAME_KIND_LABEL, MAX_PLAYERS, money } from "@/lib/game-calc";

// Customer ka QR (bina login) — table pe game shuru, player jodo, hisaab maango.
// Paisa staff confirm karta hai (QR se aaya payment PENDING rehta hai).

async function findGameTable(tableQrId: string) {
  return db.table.findFirst({
    where: { qrCodeId: tableQrId, isActive: true, qrActive: true },
    select: {
      id: true,
      label: true,
      outletId: true,
      gameKind: true,
      gameRatePerHour: true,
      gameBasePlayers: true,
      gameExtraRate: true,
      gameCapFrom: true,
      gameCapRate: true,
      gameMinCharge: true,
      gameMode: true,
      gameFrameRate: true,
      outlet: { select: { restaurantId: true, restaurant: { select: { gameNeedsApproval: true, gameTaxPercent: true, isActive: true, currency: true } } } },
    },
  });
}

// GET ?tableQrId= — table game wali hai? chal raha game (live)
export async function GET(request: Request) {
  try {
    const tableQrId = new URL(request.url).searchParams.get("tableQrId") || "";
    const table = tableQrId ? await findGameTable(tableQrId) : null;
    if (!table || !isGameTable(table) || !table.gameKind || !table.outlet.restaurant.isActive) {
      return NextResponse.json({ success: true, data: { isGame: false } });
    }
    const [game, settings] = await Promise.all([activeGame(table.id), getPaymentSettings(table.outlet.restaurantId)]);
    return NextResponse.json({
      success: true,
      data: {
        isGame: true,
        table: {
          label: table.label,
          kind: table.gameKind,
          kindLabel: GAME_KIND_LABEL[table.gameKind] ?? "Game",
          ratePerHour: Number(table.gameRatePerHour ?? 0),
          mode: table.gameMode,
          frameRate: table.gameFrameRate == null ? null : Number(table.gameFrameRate),
          basePlayers: table.gameBasePlayers,
          extraRate: Number(table.gameExtraRate),
          capFrom: table.gameCapFrom,
          capRate: table.gameCapRate == null ? null : Number(table.gameCapRate),
          minCharge: Number(table.gameMinCharge),
          taxPercent: Number(table.outlet.restaurant.gameTaxPercent),
        },
        // Approval band (2026-12-23) — QR scan karte hi game chalta hai, staff ko sirf ghanti
        needsApproval: false,
        currency: table.outlet.restaurant.currency,
        upiEnabled: !!(settings.upiEnabled && settings.upiId),
        maxPlayers: MAX_PLAYERS,
        game: game ? sessionView(game) : null,
      },
    });
  } catch (error) {
    console.error("Public game error:", error);
    return jsonError("Something went wrong", 500);
  }
}

const names = z.array(z.string().max(40).nullable()).min(1).max(MAX_PLAYERS);
const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("start"), tableQrId: z.string().min(1).max(100), names }),
  z.object({ action: z.literal("add"), tableQrId: z.string().min(1).max(100), gameId: z.string().uuid(), names }),
  z.object({
    action: z.literal("pay"),
    tableQrId: z.string().min(1).max(100),
    gameId: z.string().uuid(),
    playerIds: z.union([z.literal("ALL"), z.array(z.string().uuid()).min(1).max(MAX_PLAYERS * 4)]),
    method: z.enum(["CASH", "UPI"]),
  }),
]);

export async function POST(request: Request) {
  try {
    if (!(await rateLimit(`game:${clientIp(request)}`, 12, 60_000))) {
      return jsonError("Too many tries — please wait a moment.", 429);
    }
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError("Invalid request", 400);
    const body = parsed.data;

    const table = await findGameTable(body.tableQrId);
    if (!table || !isGameTable(table) || !table.gameKind || !table.outlet.restaurant.isActive) {
      return jsonError("Table not found", 404);
    }
    const restaurantId = table.outlet.restaurantId;
    const outlet = await outletRef(restaurantId, table.outletId);
    if (!(await outletHasAccess(restaurantId, outlet))) {
      return jsonError("This billiard club is not taking games online right now. Please ask the staff.", 403);
    }

    // Game isi table ka ho — doosri table ka game QR se na chhede
    if (body.action !== "start") {
      const current = await activeGame(table.id);
      if (!current || current.id !== body.gameId) return jsonError("This game has ended. Please refresh.", 409);
    }

    const notify = (title: string, bodyText: string, tag: string) =>
      afterResponse(() =>
        notifyRestaurant(restaurantId, { title, body: bodyText, url: "/billiard/dashboard/games", tag }, "games", table.outletId).catch((err) =>
          console.error("Game push error:", err)
        )
      );

    if (body.action === "start") {
      const game = await startGame({
        tableId: table.id,
        outletId: table.outletId,
        names: body.names,
        via: "QR",
        needsApproval: false,
      });
      notify(
        game.status === "PENDING" ? `Table ${table.label} — start game?` : `Table ${table.label} — game started`,
        `${game.players.length} player${game.players.length === 1 ? "" : "s"} · Game #${game.number}`,
        `game-${game.id}`
      );
      return NextResponse.json({ success: true, data: sessionView(game) });
    }

    if (body.action === "add") {
      const game = await addPlayers(body.gameId, table.outletId, body.names, "QR");
      notify(`Table ${table.label} — player joined`, `${body.names.length} more player${body.names.length === 1 ? "" : "s"}`, `game-${game.id}-add`);
      return NextResponse.json({ success: true, data: sessionView(game) });
    }

    const result = await settleGame({
      sessionId: body.gameId,
      outletId: table.outletId,
      playerIds: body.playerIds,
      method: body.method,
      via: "QR",
    });
    notify(
      `Table ${table.label} — collect ${money(result.amount, CURRENCY_SYMBOL[table.outlet.restaurant.currency] ?? "₹")}`,
      `${body.method === "CASH" ? "Cash" : "UPI"} payment waiting for your OK`,
      `game-pay-${result.paymentId}`
    );

    // UPI — owner ke UPI ka QR, amount bhara hua
    let upi = null;
    if (body.method === "UPI") {
      const settings = await getPaymentSettings(restaurantId);
      if (settings.upiEnabled && settings.upiId) {
        upi = await upiPaymentInfo(settings, result.amount, `Game ${result.game.number} Table ${table.label}`);
      }
    }
    return NextResponse.json({ success: true, data: { game: sessionView(result.game), paymentId: result.paymentId, amount: result.amount, upi } });
  } catch (error) {
    if (error instanceof GameError) return jsonError(error.message, error.status);
    console.error("Public game action error:", error);
    return jsonError("Something went wrong", 500);
  }
}
