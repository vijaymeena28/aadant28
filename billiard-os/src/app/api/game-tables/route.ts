import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { jsonError, requireAuth } from "@/lib/api";
import { ACTIVE_GAME_STATUSES, CURRENCY_SYMBOL, GAME_KINDS, GAME_MODES, MAX_PLAYERS } from "@/lib/game-calc";

// Game tables ka setup — kaunsi table pe game, rate, minimum, settings.
// Table wahi restaurant wali Table hai — usi QR se game bhi aur khana bhi.

const GAME_AREA = "Game Tables";

// GET — game tables + baaki (khane wali) tables + billiard settings
export async function GET() {
  try {
    const auth = await requireAuth("tables");
    if (auth.error) return auth.error;
    const { ctx } = auth;

    const [tables, restaurant, outlet] = await Promise.all([
      db.table.findMany({
        where: { outletId: ctx.outletId, isActive: true, kind: "DINE_IN" },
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
          qrActive: true,
          diningArea: { select: { name: true } },
        },
        orderBy: { label: "asc" },
      }),
      db.restaurant.findUnique({ where: { id: ctx.restaurantId }, select: { gameNeedsApproval: true, gameTaxPercent: true, currency: true } }),
      db.outlet.findUnique({ where: { id: ctx.outletId }, select: { staffSeeSales: true } }),
    ]);

    const row = (t: (typeof tables)[number]) => ({
      id: t.id,
      label: t.label,
      area: t.diningArea.name,
      kind: t.gameKind,
      ratePerHour: t.gameRatePerHour == null ? null : Number(t.gameRatePerHour),
      basePlayers: t.gameBasePlayers,
      extraRate: Number(t.gameExtraRate),
      capFrom: t.gameCapFrom,
      capRate: t.gameCapRate == null ? null : Number(t.gameCapRate),
      minCharge: Number(t.gameMinCharge),
      mode: t.gameMode,
      frameRate: t.gameFrameRate == null ? null : Number(t.gameFrameRate),
      qrActive: t.qrActive,
    });
    return NextResponse.json({
      success: true,
      data: {
        gameTables: tables.filter((t) => t.gameKind).map(row),
        otherTables: tables.filter((t) => !t.gameKind).map(row),
        settings: {
          needsApproval: !!restaurant?.gameNeedsApproval,
          taxPercent: Number(restaurant?.gameTaxPercent ?? 0),
          currency: restaurant?.currency ?? "INR",
          staffSeeSales: !!outlet?.staffSeeSales,
        },
        isOwner: ctx.role === "OWNER",
      },
    });
  } catch (error) {
    console.error("Game tables error:", error);
    return jsonError("Something went wrong", 500);
  }
}

const money = z.number().min(0).max(100_000);
// Table ka ghante ka rate: ratePerHour (basePlayers tak) + extraRate har extra player; capFrom ya zyada players pe capRate fix
// FRAME = har frame ka fix rate (frameRate); TABLE = poori table ka flat rate; PLAYER = players ke hisaab se
const gameFields = z
  .object({
    kind: z.enum(GAME_KINDS),
    mode: z.enum(GAME_MODES).default("PLAYER"),
    frameRate: money.nullable().default(null),
    ratePerHour: money.default(0),
    basePlayers: z.number().int().min(1, "Players in the base rate must be at least 1").max(MAX_PLAYERS),
    extraRate: money.default(0),
    capFrom: z.number().int().min(2, "Big group size must be at least 2").max(MAX_PLAYERS).nullable().default(null),
    capRate: money.nullable().default(null),
    minCharge: money.default(0),
  })
  .refine((f) => f.mode !== "FRAME" || (f.frameRate ?? 0) > 0, "Enter the rate per frame")
  .refine((f) => f.mode === "FRAME" || f.ratePerHour > 0, "Enter the rate")
  .refine((f) => (f.capFrom == null) === (f.capRate == null), "For a big group rate, enter both the number of players and the rate")
  .refine((f) => f.capFrom == null || f.capFrom > f.basePlayers, "Big group size must be more than the players in the base rate");

// Jo mode nahi, uske rate khaali — baad mein mode badle toh purana rate galti se na lage
const tableData = (f: z.infer<typeof gameFields>) => {
  const player = f.mode === "PLAYER";
  return {
    gameKind: f.kind,
    gameMode: f.mode,
    gameFrameRate: f.mode === "FRAME" ? f.frameRate : null,
    gameRatePerHour: f.mode === "FRAME" ? null : f.ratePerHour,
    gameBasePlayers: player ? f.basePlayers : 2,
    gameExtraRate: player ? f.extraRate : 0,
    gameCapFrom: player ? f.capFrom : null,
    gameCapRate: player ? f.capRate : null,
    gameMinCharge: f.mode === "FRAME" ? 0 : f.minCharge,
  };
};

const firstError = (e: z.ZodError) => e.issues[0]?.message || "Invalid details";

// POST — nayi game table ("Game Tables" area mein, apne aap banta hai)
export async function POST(request: Request) {
  try {
    const auth = await requireAuth("tables");
    if (auth.error) return auth.error;
    const { ctx } = auth;

    const raw = await request.json().catch(() => null);
    const label = z.string().trim().min(1, "Enter a table name").max(30).safeParse(raw?.label);
    if (!label.success) return jsonError(firstError(label.error), 400);
    const parsed = gameFields.safeParse(raw);
    if (!parsed.success) return jsonError(firstError(parsed.error), 400);

    if (await db.table.findFirst({ where: { outletId: ctx.outletId, label: label.data } })) {
      return jsonError(`Table "${label.data}" already exists`, 409);
    }

    const table = await db.$transaction(async (tx) => {
      const area =
        (await tx.diningArea.findFirst({ where: { outletId: ctx.outletId, name: GAME_AREA, kind: "DINE_IN", isActive: true } })) ??
        (await tx.diningArea.create({ data: { outletId: ctx.outletId, name: GAME_AREA, sortOrder: -1 } }));
      return tx.table.create({ data: { outletId: ctx.outletId, diningAreaId: area.id, label: label.data, ...tableData(parsed.data) } });
    });
    return NextResponse.json({ success: true, data: { id: table.id } });
  } catch (error) {
    console.error("Create game table error:", error);
    return jsonError("Something went wrong", 500);
  }
}

const settingsSchema = z.object({ needsApproval: z.boolean(), taxPercent: z.number().min(0).max(28) });
// Sirf owner — paisa kis currency mein dikhe, aur is branch ka staff aaj ka sale dekhe ya nahi
const ownerSettings = z.object({
  currency: z.enum(Object.keys(CURRENCY_SYMBOL) as [string, ...string[]]).optional(),
  staffSeeSales: z.boolean().optional(),
});

// PATCH — { needsApproval, taxPercent } settings / { tableId, removeGame } game hatao / { tableId, ...rate } rate badlo
export async function PATCH(request: Request) {
  try {
    const auth = await requireAuth("tables");
    if (auth.error) return auth.error;
    const { ctx } = auth;

    const raw = await request.json().catch(() => null);

    if (raw && ("currency" in raw || "staffSeeSales" in raw)) {
      if (ctx.role !== "OWNER") return jsonError("Only the owner can change this", 403);
      const o = ownerSettings.safeParse(raw);
      if (!o.success) return jsonError("Invalid setting", 400);
      if (o.data.currency) await db.restaurant.update({ where: { id: ctx.restaurantId }, data: { currency: o.data.currency } });
      if (o.data.staffSeeSales != null) {
        await db.outlet.update({ where: { id: ctx.outletId }, data: { staffSeeSales: o.data.staffSeeSales } });
        await db.auditLog.create({
          data: { userId: ctx.userId, restaurantId: ctx.restaurantId, action: "STAFF_SEE_SALES", entity: "Outlet", entityId: ctx.outletId, details: { on: o.data.staffSeeSales } },
        });
      }
      return NextResponse.json({ success: true });
    }

    if (raw && "needsApproval" in raw) {
      const settings = settingsSchema.safeParse(raw);
      if (!settings.success) return jsonError("GST must be between 0 and 28", 400);
      await db.restaurant.update({
        where: { id: ctx.restaurantId },
        data: { gameNeedsApproval: settings.data.needsApproval, gameTaxPercent: settings.data.taxPercent },
      });
      return NextResponse.json({ success: true });
    }

    const tableId = z.string().uuid().safeParse(raw?.tableId);
    if (!tableId.success) return jsonError("Table not found", 404);
    const table = await db.table.findFirst({ where: { id: tableId.data, outletId: ctx.outletId, isActive: true } });
    if (!table) return jsonError("Table not found", 404);

    // Game hatao — sirf khane ki table rahe (game ki history rehti hai)
    if (raw.removeGame === true) {
      const running = await db.gameSession.findFirst({ where: { tableId: table.id, status: { in: ACTIVE_GAME_STATUSES } }, select: { id: true } });
      if (running) return jsonError("A game is running on this table. Please finish it first.", 400);
      await db.table.update({
        where: { id: table.id },
        data: { gameKind: null, gameRatePerHour: null, gameExtraRate: 0, gameCapFrom: null, gameCapRate: null, gameMinCharge: 0, gameMode: "PLAYER", gameFrameRate: null },
      });
      return NextResponse.json({ success: true });
    }

    // Naya rate agle game se lagta hai — chalte game ka rate shuru wala hi rehta hai
    const parsed = gameFields.safeParse(raw);
    if (!parsed.success) return jsonError(firstError(parsed.error), 400);
    await db.table.update({ where: { id: table.id }, data: tableData(parsed.data) });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Update game table error:", error);
    return jsonError("Something went wrong", 500);
  }
}
