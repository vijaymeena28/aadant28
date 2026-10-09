import { NextResponse } from "next/server";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { jsonError, requireAuth } from "@/lib/api";

// Saaman ka stock — paani, soap, towel, minibar. ?count=1 — kam stock ki ginti (sidebar badge)
export async function GET(request: Request) {
  try {
    const auth = await requireAuth("housekeeping");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const items = await db.hotelStock.findMany({ where: { outletId: ctx.outletId, isActive: true }, orderBy: { name: "asc" } });
    const low = items.filter((i) => Number(i.quantity) <= Number(i.lowAt));
    if (new URL(request.url).searchParams.get("count") === "1") {
      return NextResponse.json({ success: true, data: { low: low.length } });
    }
    return NextResponse.json({
      success: true,
      data: {
        canEdit: ctx.role === "OWNER" || ctx.role === "MANAGER",
        items: items.map((i) => ({
          id: i.id,
          name: i.name,
          unit: i.unit,
          quantity: Number(i.quantity),
          lowAt: Number(i.lowAt),
          low: Number(i.quantity) <= Number(i.lowAt),
        })),
      },
    });
  } catch (error) {
    console.error("List stock error:", error);
    return jsonError("Something went wrong", 500);
  }
}

const createSchema = z.object({
  name: z.string().trim().min(1, "Enter the item name").max(60),
  unit: z.string().trim().min(1).max(20).default("pcs"),
  quantity: z.coerce.number().min(0).max(1000000).default(0),
  lowAt: z.coerce.number().min(0).max(1000000).default(0),
});

// Naya item — sirf owner / manager
export async function POST(request: Request) {
  try {
    const auth = await requireAuth("rooms");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const parsed = createSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError(parsed.error.issues[0]?.message || "Invalid details", 400);
    const d = parsed.data;
    const dup = await db.hotelStock.findFirst({ where: { outletId: ctx.outletId, isActive: true, name: { equals: d.name, mode: "insensitive" } }, select: { id: true } });
    if (dup) return jsonError(`${d.name} is already in the stock list`, 409);
    await db.$transaction(async (tx) => {
      const s = await tx.hotelStock.create({ data: { restaurantId: ctx.restaurantId, outletId: ctx.outletId, name: d.name, unit: d.unit, quantity: d.quantity, lowAt: d.lowAt } });
      if (d.quantity > 0) await tx.hotelStockMove.create({ data: { stockId: s.id, change: d.quantity, reason: "IN", note: "Opening stock", createdById: ctx.userId } });
    });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Create stock error:", error);
    return jsonError("Something went wrong", 500);
  }
}

const patchSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(1).max(60).optional(),
  unit: z.string().trim().min(1).max(20).optional(),
  lowAt: z.coerce.number().min(0).max(1000000).optional(),
});

export async function PATCH(request: Request) {
  try {
    const auth = await requireAuth("rooms");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const parsed = patchSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError("Invalid details", 400);
    const { id, ...data } = parsed.data;
    const { count } = await db.hotelStock.updateMany({ where: { id, outletId: ctx.outletId }, data: data as Prisma.HotelStockUpdateManyMutationInput });
    if (!count) return jsonError("Item not found", 404);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Update stock error:", error);
    return jsonError("Something went wrong", 500);
  }
}

// Hatao (soft) — free items se juda ho toh woh link bhi hatao
export async function DELETE(request: Request) {
  try {
    const auth = await requireAuth("rooms");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const id = new URL(request.url).searchParams.get("id") || "";
    const { count } = await db.hotelStock.updateMany({ where: { id, outletId: ctx.outletId }, data: { isActive: false } });
    if (!count) return jsonError("Item not found", 404);
    await db.serviceItem.updateMany({ where: { outletId: ctx.outletId, stockId: id }, data: { stockId: null } });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Delete stock error:", error);
    return jsonError("Something went wrong", 500);
  }
}
