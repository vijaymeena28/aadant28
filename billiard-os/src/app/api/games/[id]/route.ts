import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { jsonError, requireAuth } from "@/lib/api";
import { gameInclude, sessionView } from "@/lib/game";
import { hideMoney } from "@/lib/game-calc";

// GET — ek game ki poori detail (bill print ke liye)
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireAuth("games");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const { id } = await params;

    const game = await db.gameSession.findFirst({
      where: { id, outletId: ctx.outletId },
      include: { ...gameInclude, table: { select: { label: true, gameKind: true } } },
    });
    if (!game) return jsonError("Game not found", 404);

    // Staff ko sale dikhana band (owner ka toggle) — purane game ki rakam nahi (history jaisa). Chalta / abhi khatam hua
    // game (12 ghante tak) ka bill print hota rahe
    const outlet = await db.outlet.findUnique({ where: { id: ctx.outletId }, select: { staffSeeSales: true } });
    const showSales = ctx.role === "OWNER" || !!outlet?.staffSeeSales;
    const old = !!game.endedAt && game.endedAt.getTime() < Date.now() - 12 * 60 * 60_000;
    const view = !showSales && old ? hideMoney(sessionView(game)) : sessionView(game);

    const r = await db.restaurant.findUnique({
      where: { id: ctx.restaurantId },
      select: { name: true, logo: true, address: true, city: true, phone: true, gstNumber: true, taxLabel: true },
    });

    return NextResponse.json({
      success: true,
      data: { game: view, tableLabel: game.table.label, kind: game.table.gameKind, restaurant: r },
    });
  } catch (error) {
    console.error("Game detail error:", error);
    return jsonError("Something went wrong", 500);
  }
}
