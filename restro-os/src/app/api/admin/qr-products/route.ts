import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/admin";
import { logAdmin } from "@/lib/admin-log";

// Printed QR ke items aur rate — admin set karta hai

export async function GET() {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;
  const products = await db.qrProduct.findMany({ orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] });
  return NextResponse.json({ success: true, data: products.map((p) => ({ ...p, price: Number(p.price) })) });
}

const schema = z.object({
  name: z.string().trim().min(2, "Please enter a name").max(60),
  description: z.string().trim().max(200).optional(),
  price: z.number().min(1, "Price must be at least ₹1").max(100000),
});

export async function POST(request: Request) {
  try {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ success: false, error: parsed.error.issues[0]?.message }, { status: 400 });
    const count = await db.qrProduct.count();
    const p = await db.qrProduct.create({
      data: { name: parsed.data.name, description: parsed.data.description || null, price: parsed.data.price, sortOrder: count + 1 },
    });
    await logAdmin(request, auth.admin.id, "QR_PRODUCT_CREATE", "QrProduct", p.id, parsed.data);
    return NextResponse.json({ success: true, data: { id: p.id } });
  } catch (error) {
    console.error("Create QR product error:", error);
    return NextResponse.json({ success: false, error: "Something went wrong" }, { status: 500 });
  }
}

const patchSchema = schema.partial().extend({ id: z.string().min(1), isActive: z.boolean().optional() });

export async function PATCH(request: Request) {
  try {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;
    const parsed = patchSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ success: false, error: parsed.error.issues[0]?.message }, { status: 400 });
    const { id, ...data } = parsed.data;
    await db.qrProduct.update({ where: { id }, data });
    await logAdmin(request, auth.admin.id, "QR_PRODUCT_EDIT", "QrProduct", id, data);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Update QR product error:", error);
    return NextResponse.json({ success: false, error: "Something went wrong" }, { status: 500 });
  }
}
