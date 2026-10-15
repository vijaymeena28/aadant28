import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireAuth, jsonError } from "@/lib/api";
import { INVENTORY_MANAGERS } from "@/lib/inventory";

async function guard() {
  const auth = await requireAuth("inventory");
  if (auth.error) return { error: auth.error };
  if (!INVENTORY_MANAGERS.includes(auth.ctx.role)) return { error: jsonError("Only the owner or manager can manage suppliers", 403) };
  return { ctx: auth.ctx };
}

const schema = z.object({
  name: z.string().trim().min(2, "Please enter the supplier name").max(80),
  phone: z.string().trim().max(15).optional(),
  notes: z.string().trim().max(200).optional(),
});

export async function POST(request: Request) {
  try {
    const g = await guard();
    if (g.error) return g.error;
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError(parsed.error.issues[0]?.message || "Invalid supplier", 400);
    const s = await db.supplier.create({
      data: { restaurantId: g.ctx.restaurantId, name: parsed.data.name, phone: parsed.data.phone || null, notes: parsed.data.notes || null },
    });
    return NextResponse.json({ success: true, data: { id: s.id } });
  } catch (error) {
    console.error("Create supplier error:", error);
    return jsonError("Something went wrong", 500);
  }
}

export async function DELETE(request: Request) {
  try {
    const g = await guard();
    if (g.error) return g.error;
    const id = new URL(request.url).searchParams.get("id") || "";
    const res = await db.supplier.updateMany({ where: { id, restaurantId: g.ctx.restaurantId }, data: { isActive: false } });
    if (res.count === 0) return jsonError("Supplier not found", 404);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Delete supplier error:", error);
    return jsonError("Something went wrong", 500);
  }
}
