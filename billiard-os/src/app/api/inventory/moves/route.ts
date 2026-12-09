import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireAuth, jsonError } from "@/lib/api";
import { INVENTORY_MANAGERS, InventoryError, recordCount, recordPurchase, recordWastage } from "@/lib/inventory";

// GET ?stockItemId= — Maal ka poora hisaab (history)
export async function GET(request: Request) {
  try {
    const auth = await requireAuth("inventory");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const stockItemId = new URL(request.url).searchParams.get("stockItemId") || undefined;

    const moves = await db.stockMove.findMany({
      where: { restaurantId: ctx.restaurantId, ...(stockItemId ? { stockItemId } : {}) },
      include: { stockItem: { select: { name: true, unit: true } } },
      orderBy: { createdAt: "desc" },
      take: 200,
    });
    const supplierIds = Array.from(new Set(moves.map((m) => m.supplierId).filter(Boolean))) as string[];
    const suppliers = supplierIds.length ? await db.supplier.findMany({ where: { id: { in: supplierIds }, restaurantId: ctx.restaurantId }, select: { id: true, name: true } }) : [];

    return NextResponse.json({
      success: true,
      data: moves.map((m) => ({
        id: m.id,
        type: m.type,
        item: m.stockItem.name,
        unit: m.stockItem.unit,
        qty: Number(m.qty),
        unitCost: m.unitCost != null ? Number(m.unitCost) : null,
        totalCost: m.totalCost != null ? Number(m.totalCost) : null,
        reason: m.reason,
        billNo: m.billNo,
        supplier: suppliers.find((s) => s.id === m.supplierId)?.name ?? null,
        createdAt: m.createdAt,
      })),
    });
  } catch (error) {
    console.error("Get stock moves error:", error);
    return jsonError("Something went wrong", 500);
  }
}

const schema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("purchase"),
    stockItemId: z.string().min(1),
    qty: z.number().positive("Quantity must be more than 0").max(1_000_000),
    unitCost: z.number().min(0).max(1_000_000),
    supplierId: z.string().nullable().optional(),
    billNo: z.string().trim().max(40).optional(),
  }),
  z.object({
    action: z.literal("wastage"),
    stockItemId: z.string().min(1),
    qty: z.number().positive("Quantity must be more than 0").max(1_000_000),
    reason: z.string().trim().min(2, "Please write a reason").max(120),
  }),
  z.object({
    action: z.literal("count"),
    stockItemId: z.string().min(1),
    countedQty: z.number().min(0).max(1_000_000),
  }),
]);

// POST — Maal aaya / kharab hua / ginti
export async function POST(request: Request) {
  try {
    const auth = await requireAuth("inventory");
    if (auth.error) return auth.error;
    const { ctx } = auth;

    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError(parsed.error.issues[0]?.message || "Invalid entry", 400);
    const b = parsed.data;

    // Kitchen staff sirf kharab maal likh sakta hai
    if (b.action !== "wastage" && !INVENTORY_MANAGERS.includes(ctx.role)) {
      return jsonError("Only the owner or manager can do this", 403);
    }

    if (b.action === "purchase" && b.supplierId && !(await db.supplier.findFirst({ where: { id: b.supplierId, restaurantId: ctx.restaurantId }, select: { id: true } }))) {
      return jsonError("Supplier not found", 400);
    }

    const item = await db.$transaction(async (tx) => {
      if (b.action === "purchase") {
        return recordPurchase(tx, {
          restaurantId: ctx.restaurantId,
          stockItemId: b.stockItemId,
          qty: b.qty,
          unitCost: b.unitCost,
          supplierId: b.supplierId || undefined,
          billNo: b.billNo || undefined,
          createdBy: ctx.userId,
        });
      }
      if (b.action === "wastage") {
        return recordWastage(tx, { restaurantId: ctx.restaurantId, stockItemId: b.stockItemId, qty: b.qty, reason: b.reason, createdBy: ctx.userId });
      }
      return recordCount(tx, { restaurantId: ctx.restaurantId, stockItemId: b.stockItemId, countedQty: b.countedQty, createdBy: ctx.userId });
    });

    return NextResponse.json({ success: true, data: { currentQty: Number(item.currentQty) } });
  } catch (error) {
    if (error instanceof InventoryError) return jsonError(error.message, 400);
    console.error("Stock move error:", error);
    return jsonError("Something went wrong", 500);
  }
}
