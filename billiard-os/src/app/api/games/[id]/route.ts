import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { jsonError, requireAuth } from "@/lib/api";
import { gameInclude, sessionView } from "@/lib/game";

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

    const r = await db.restaurant.findUnique({
      where: { id: ctx.restaurantId },
      select: { name: true, logo: true, address: true, city: true, phone: true, gstNumber: true, taxLabel: true },
    });

    return NextResponse.json({
      success: true,
      data: { game: sessionView(game), tableLabel: game.table.label, kind: game.table.gameKind, restaurant: r },
    });
  } catch (error) {
    console.error("Game detail error:", error);
    return jsonError("Something went wrong", 500);
  }
}
