import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { jsonError, requireAuth } from "@/lib/api";

// Advanced billing — hotel ki suvidhayein (water park, bonfire, room decoration...) jo ek tap mein room bill mein judti hain.
// List front desk dekhe; banana / badalna / hatana sirf owner + manager ("rooms").
const schema = z.object({
  name: z.string().trim().min(2, "Enter the amenity name").max(60),
  price: z.coerce.number().min(0, "Rate cannot be less than 0").max(500000),
  sacCode: z.string().trim().regex(/^\d{4,8}$/, "SAC code must be 4 to 8 digits").optional().or(z.literal("")),
  gstPercent: z.coerce.number().min(0, "GST must be 0 to 28%").max(28, "GST must be 0 to 28%").default(0),
  isActive: z.boolean().default(true),
});

async function advancedOn(restaurantId: string) {
  const h = await db.restaurant.findUnique({ where: { id: restaurantId }, select: { advancedBilling: true } });
  return !!h?.advancedBilling;
}

const shape = (a: { id: string; name: string; price: unknown; sacCode: string | null; gstPercent: unknown; isActive: boolean }) => ({
  id: a.id,
  name: a.name,
  price: Number(a.price),
  sacCode: a.sacCode,
  gstPercent: Number(a.gstPercent),
  isActive: a.isActive,
});

export async function GET(request: Request) {
  try {
    const auth = await requireAuth("frontdesk");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    if (!(await advancedOn(ctx.restaurantId))) return NextResponse.json({ success: true, data: [] });
    const all = new URL(request.url).searchParams.get("all") === "1";
    const rows = await db.hotelAmenity.findMany({
      where: { outletId: ctx.outletId, ...(all ? {} : { isActive: true }) },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    });
    return NextResponse.json({ success: true, data: rows.map(shape) });
  } catch (error) {
    console.error("List amenities error:", error);
    return jsonError("Something went wrong", 500);
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireAuth("rooms");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    if (!(await advancedOn(ctx.restaurantId))) return jsonError("Amenities are not turned on for this hotel", 400);
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError(parsed.error.issues[0]?.message || "Invalid details", 400);
    const d = parsed.data;
    if ((await db.hotelAmenity.count({ where: { outletId: ctx.outletId } })) >= 100) return jsonError("You can add up to 100 amenities", 400);
    const a = await db.hotelAmenity.create({
      data: { restaurantId: ctx.restaurantId, outletId: ctx.outletId, name: d.name, price: d.price, sacCode: d.sacCode || null, gstPercent: d.gstPercent, isActive: d.isActive },
    });
    return NextResponse.json({ success: true, data: shape(a) });
  } catch (error) {
    console.error("Create amenity error:", error);
    return jsonError("Something went wrong", 500);
  }
}

export async function PUT(request: Request) {
  try {
    const auth = await requireAuth("rooms");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const body = await request.json().catch(() => null);
    const parsed = schema.safeParse(body);
    if (!parsed.success) return jsonError(parsed.error.issues[0]?.message || "Invalid details", 400);
    const d = parsed.data;
    const id = String(body?.id ?? "");
    const { count } = await db.hotelAmenity.updateMany({
      where: { id, outletId: ctx.outletId },
      data: { name: d.name, price: d.price, sacCode: d.sacCode || null, gstPercent: d.gstPercent, isActive: d.isActive },
    });
    if (!count) return jsonError("Amenity not found", 404);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Update amenity error:", error);
    return jsonError("Something went wrong", 500);
  }
}

// Hatane se purane bill nahi badalte (charge mein naam, rate, SAC, GST pehle se likha hai)
export async function DELETE(request: Request) {
  try {
    const auth = await requireAuth("rooms");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const id = new URL(request.url).searchParams.get("id") || "";
    const { count } = await db.hotelAmenity.deleteMany({ where: { id, outletId: ctx.outletId } });
    if (!count) return jsonError("Amenity not found", 404);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Delete amenity error:", error);
    return jsonError("Something went wrong", 500);
  }
}
