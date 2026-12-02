import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { jsonError, requireAuth } from "@/lib/api";
import { clearGuestPageCache } from "@/lib/hotel/guest-cache";

// Room service ki list — FREE (towel, paani...) aur PAID (menu). ?kind=FREE|PAID
export async function GET(request: Request) {
  try {
    const auth = await requireAuth("rooms");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const kind = new URL(request.url).searchParams.get("kind") === "PAID" ? "PAID" : "FREE";
    const items = await db.serviceItem.findMany({
      where: { outletId: ctx.outletId, kind },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      select: { id: true, name: true, category: true, price: true, maxQty: true, isActive: true, stockId: true, stockPerUnit: true },
    });
    return NextResponse.json({ success: true, data: items.map((i) => ({ ...i, price: Number(i.price), stockPerUnit: Number(i.stockPerUnit) })) });
  } catch (error) {
    console.error("List service items error:", error);
    return jsonError("Something went wrong", 500);
  }
}

const createSchema = z.object({
  kind: z.enum(["FREE", "PAID"]),
  // Ek ya kai naam ek saath (comma se)
  names: z.array(z.string().trim().min(1).max(60)).min(1, "Enter an item name").max(30),
  category: z.string().trim().max(40).optional(),
  price: z.coerce.number().min(0).max(100000).default(0),
  maxQty: z.coerce.number().int().min(1).max(20).default(5),
});

export async function POST(request: Request) {
  try {
    const auth = await requireAuth("rooms");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const parsed = createSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError(parsed.error.issues[0]?.message || "Invalid details", 400);
    const d = parsed.data;
    if (d.kind === "PAID" && d.price <= 0) return jsonError("Please enter a price", 400);

    const count = await db.serviceItem.count({ where: { outletId: ctx.outletId, kind: d.kind } });
    if (count + d.names.length > 200) return jsonError("Too many items", 400);
    await db.serviceItem.createMany({
      data: Array.from(new Set(d.names)).map((name, i) => ({
        restaurantId: ctx.restaurantId,
        outletId: ctx.outletId,
        kind: d.kind,
        name,
        category: d.category || null,
        price: d.kind === "PAID" ? d.price : 0,
        maxQty: d.maxQty,
        sortOrder: count + i + 1,
      })),
    });
    clearGuestPageCache(ctx.outletId); // guest ke room page ka cache turant taaza
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Create service item error:", error);
    return jsonError("Something went wrong", 500);
  }
}

const patchSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(1).max(60).optional(),
  category: z.string().trim().max(40).nullable().optional(),
  price: z.coerce.number().min(0).max(100000).optional(),
  maxQty: z.coerce.number().int().min(1).max(20).optional(),
  isActive: z.boolean().optional(),
  // Stock se jodo (Done pe ghate) — null = alag
  stockId: z.string().nullable().optional(),
  stockPerUnit: z.coerce.number().positive().max(1000).optional(),
});

export async function PATCH(request: Request) {
  try {
    const auth = await requireAuth("rooms");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const parsed = patchSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError(parsed.error.issues[0]?.message || "Invalid details", 400);
    const d = parsed.data;
    if (d.stockId && !(await db.hotelStock.findFirst({ where: { id: d.stockId, outletId: ctx.outletId, isActive: true }, select: { id: true } }))) {
      return jsonError("Stock item not found", 404);
    }
    const { count } = await db.serviceItem.updateMany({
      where: { id: d.id, outletId: ctx.outletId },
      data: {
        name: d.name,
        category: d.category === undefined ? undefined : d.category || null,
        price: d.price,
        maxQty: d.maxQty,
        isActive: d.isActive,
        stockId: d.stockId,
        stockPerUnit: d.stockPerUnit,
      },
    });
    if (!count) return jsonError("Item not found", 404);
    clearGuestPageCache(ctx.outletId); // guest ke room page ka cache turant taaza
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Update service item error:", error);
    return jsonError("Something went wrong", 500);
  }
}

// Purane orders mein naam/daam save hai — item hatana safe
export async function DELETE(request: Request) {
  try {
    const auth = await requireAuth("rooms");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const id = new URL(request.url).searchParams.get("id") || "";
    const { count } = await db.serviceItem.deleteMany({ where: { id, outletId: ctx.outletId } });
    if (!count) return jsonError("Item not found", 404);
    clearGuestPageCache(ctx.outletId); // guest ke room page ka cache turant taaza
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Delete service item error:", error);
    return jsonError("Something went wrong", 500);
  }
}
