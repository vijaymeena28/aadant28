import { NextResponse } from "next/server";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { requireAuth, jsonError } from "@/lib/api";
import { INVENTORY_MANAGERS, InventoryError, recordPurchase, UNITS } from "@/lib/inventory";

async function guard() {
  const auth = await requireAuth("inventory");
  if (auth.error) return { error: auth.error };
  if (!INVENTORY_MANAGERS.includes(auth.ctx.role)) return { error: jsonError("Only the owner or manager can change stock items", 403) };
  return { ctx: auth.ctx };
}

const itemSchema = z.object({
  name: z.string().trim().min(2, "Please enter the item name").max(60),
  unit: z.enum(UNITS),
  category: z.string().trim().max(40).optional(),
  lowStockLevel: z.number().min(0).max(1_000_000).default(0),
  supplierId: z.string().nullable().optional(),
  openingQty: z.number().min(0).max(1_000_000).default(0),
  openingCost: z.number().min(0).max(1_000_000).default(0), // ek unit ka rate
});

// POST — Naya stock item (shuru ka stock bhi)
export async function POST(request: Request) {
  try {
    const g = await guard();
    if (g.error) return g.error;
    const parsed = itemSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError(parsed.error.issues[0]?.message || "Invalid item", 400);
    const b = parsed.data;
    // Supplier isi business ka ho (doosre ka id daal ke uska naam list mein na aaye)
    if (b.supplierId && !(await db.supplier.findFirst({ where: { id: b.supplierId, restaurantId: g.ctx.restaurantId }, select: { id: true } }))) {
      return jsonError("Supplier not found", 400);
    }

    const item = await db.$transaction(async (tx) => {
      const created = await tx.stockItem.create({
        data: {
          restaurantId: g.ctx.restaurantId,
          name: b.name,
          unit: b.unit,
          category: b.category || null,
          lowStockLevel: b.lowStockLevel,
          supplierId: b.supplierId || null,
          avgCost: b.openingCost,
        },
      });
      if (b.openingQty > 0) {
        await recordPurchase(tx, {
          restaurantId: g.ctx.restaurantId,
          stockItemId: created.id,
          qty: b.openingQty,
          unitCost: b.openingCost,
          createdBy: g.ctx.userId,
        });
        // Pehli entry "Opening" dikhe, "Purchase" nahi
        await tx.stockMove.updateMany({ where: { stockItemId: created.id, type: "PURCHASE" }, data: { type: "OPENING" } });
      }
      return created;
    });
    return NextResponse.json({ success: true, data: { id: item.id } });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return jsonError("An item with this name already exists", 409);
    }
    if (error instanceof InventoryError) return jsonError(error.message, 400);
    console.error("Create stock item error:", error);
    return jsonError("Something went wrong", 500);
  }
}

const patchSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(2).max(60).optional(),
  category: z.string().trim().max(40).nullable().optional(),
  lowStockLevel: z.number().min(0).max(1_000_000).optional(),
  supplierId: z.string().nullable().optional(),
});

// PATCH — Naam / category / alert level / supplier (stock sirf entries se badalta hai)
export async function PATCH(request: Request) {
  try {
    const g = await guard();
    if (g.error) return g.error;
    const parsed = patchSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError(parsed.error.issues[0]?.message || "Invalid data", 400);
    const { id, ...data } = parsed.data;
    if (data.supplierId && !(await db.supplier.findFirst({ where: { id: data.supplierId, restaurantId: g.ctx.restaurantId }, select: { id: true } }))) {
      return jsonError("Supplier not found", 400);
    }
    const res = await db.stockItem.updateMany({ where: { id, restaurantId: g.ctx.restaurantId }, data });
    if (res.count === 0) return jsonError("Item not found", 404);
    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return jsonError("An item with this name already exists", 409);
    }
    console.error("Update stock item error:", error);
    return jsonError("Something went wrong", 500);
  }
}

// DELETE — Item hatao (history bachi rahe — soft delete, recipe se bhi hata do)
export async function DELETE(request: Request) {
  try {
    const g = await guard();
    if (g.error) return g.error;
    const id = new URL(request.url).searchParams.get("id") || "";
    const item = await db.stockItem.findFirst({ where: { id, restaurantId: g.ctx.restaurantId } });
    if (!item) return jsonError("Item not found", 404);
    await db.$transaction([
      db.recipeLine.deleteMany({ where: { stockItemId: id } }),
      db.stockItem.update({ where: { id }, data: { isActive: false, name: `${item.name} (deleted ${id.slice(0, 6)})` } }),
    ]);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Delete stock item error:", error);
    return jsonError("Something went wrong", 500);
  }
}
