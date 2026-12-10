import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireAuth, jsonError } from "@/lib/api";

// Shop — protein, shaker, t-shirt. Bikri GymPayment (kind PRODUCT) se, stock wahin ghatta hai
// Edit (PATCH) mein sirf bheje gaye khaane badlein — isliye base mein default nahi (zod 4 .partial() ke andar bhi default bhar deta hai); default sirf naya banate waqt
const base = z.object({
  name: z.string().trim().min(1).max(80),
  price: z.number().min(0).max(1_000_000),
  stock: z.number().int().min(-100000).max(1_000_000),
  isActive: z.boolean(),
});
const fields = base.extend({
  stock: base.shape.stock.default(0),
  isActive: base.shape.isActive.default(true),
});

export async function GET() {
  try {
    const auth = await requireAuth("products");
    if (auth.error) return auth.error;
    const rows = await db.gymProduct.findMany({ where: { outletId: auth.ctx.outletId }, orderBy: [{ isActive: "desc" }, { name: "asc" }] });
    return NextResponse.json({ success: true, data: rows });
  } catch (error) {
    console.error("Gym products GET error:", error);
    return jsonError("Something went wrong", 500);
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireAuth("products");
    if (auth.error) return auth.error;
    const parsed = fields.safeParse(await request.json());
    if (!parsed.success) return jsonError("Please enter name and price", 400);
    const row = await db.gymProduct.create({ data: { ...parsed.data, restaurantId: auth.ctx.restaurantId, outletId: auth.ctx.outletId } });
    return NextResponse.json({ success: true, data: row });
  } catch (error) {
    console.error("Gym products POST error:", error);
    return jsonError("Something went wrong", 500);
  }
}

// Badlo — ya stock jodo (addStock: naya maal aaya)
export async function PATCH(request: Request) {
  try {
    const auth = await requireAuth("products");
    if (auth.error) return auth.error;
    const parsed = base.partial().extend({ id: z.string(), addStock: z.number().int().optional() }).safeParse(await request.json());
    if (!parsed.success) return jsonError("Invalid request", 400);
    const { id, addStock, ...rest } = parsed.data;
    await db.gymProduct.updateMany({
      where: { id, outletId: auth.ctx.outletId },
      data: { ...rest, ...(addStock ? { stock: { increment: addStock } } : {}) },
    });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Gym products PATCH error:", error);
    return jsonError("Something went wrong", 500);
  }
}
