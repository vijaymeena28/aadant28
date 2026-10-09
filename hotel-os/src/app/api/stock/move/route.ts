import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { jsonError, requireAuth } from "@/lib/api";
import { money } from "@/lib/hotel";

// Stock aaya / gaya — IN (kharida) / USE (istemal) / ADJUST (gin ke sahi kiya: naya total). GET ?stockId= — pichle 50 badlav
export async function GET(request: Request) {
  try {
    const auth = await requireAuth("housekeeping");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const stockId = new URL(request.url).searchParams.get("stockId") || "";
    const item = await db.hotelStock.findFirst({ where: { id: stockId, outletId: ctx.outletId }, select: { id: true } });
    if (!item) return jsonError("Item not found", 404);
    const moves = await db.hotelStockMove.findMany({ where: { stockId }, orderBy: { createdAt: "desc" }, take: 50 });
    const users = await db.user.findMany({ where: { id: { in: moves.map((m) => m.createdById ?? "") } }, select: { id: true, name: true } });
    return NextResponse.json({
      success: true,
      data: moves.map((m) => ({ id: m.id, change: Number(m.change), reason: m.reason, note: m.note, by: users.find((u) => u.id === m.createdById)?.name ?? "Guest request", at: m.createdAt })),
    });
  } catch (error) {
    console.error("Stock moves error:", error);
    return jsonError("Something went wrong", 500);
  }
}

const schema = z.object({
  stockId: z.string().min(1),
  reason: z.enum(["IN", "USE", "ADJUST"]),
  // IN / USE: kitna; ADJUST: gin ke asli kitna hai
  quantity: z.coerce.number().min(0).max(1000000),
  note: z.string().trim().max(200).optional(),
});

export async function POST(request: Request) {
  try {
    const auth = await requireAuth("housekeeping");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError("Enter a quantity", 400);
    const d = parsed.data;

    const after = await db.$transaction(async (tx) => {
      // Row lock — do log ek saath badlein toh bhi ginti sahi
      const rows = await tx.$queryRaw<{ quantity: string }[]>`SELECT quantity FROM hotel_stock WHERE id = ${d.stockId} AND "outletId" = ${ctx.outletId} FOR UPDATE`;
      if (!rows.length) return null;
      const now = Number(rows[0].quantity);
      const change = d.reason === "IN" ? d.quantity : d.reason === "USE" ? -d.quantity : money(d.quantity - now);
      if (change === 0) return now;
      await tx.hotelStock.update({ where: { id: d.stockId }, data: { quantity: { increment: change } } });
      await tx.hotelStockMove.create({ data: { stockId: d.stockId, change, reason: d.reason, note: d.note || null, createdById: ctx.userId } });
      return money(now + change);
    });
    if (after === null) return jsonError("Item not found", 404);
    return NextResponse.json({ success: true, data: { quantity: after } });
  } catch (error) {
    console.error("Stock move error:", error);
    return jsonError("Something went wrong", 500);
  }
}
