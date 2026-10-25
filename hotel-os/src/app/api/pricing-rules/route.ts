import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { jsonError, requireAuth } from "@/lib/api";

// Smart pricing — occupancy ke rules ("80% se zyada bhara → +15%"). Rate calendar page se (owner / manager).

// GET — is branch ke rules
export async function GET() {
  try {
    const auth = await requireAuth("rooms");
    if (auth.error) return auth.error;
    const rules = await db.pricingRule.findMany({ where: { outletId: auth.ctx.outletId }, orderBy: [{ condition: "asc" }, { occupancy: "desc" }] });
    return NextResponse.json({ success: true, data: rules });
  } catch (error) {
    console.error("Pricing rules GET error:", error);
    return jsonError("Something went wrong", 500);
  }
}

const ruleSchema = z
  .object({
    roomTypeId: z.string().min(1).max(100).nullable(),
    condition: z.enum(["ABOVE", "BELOW"]),
    occupancy: z.coerce.number().int().min(1, "Occupancy must be 1–100%").max(100, "Occupancy must be 1–100%"),
    percent: z.coerce.number().int().min(-90, "Up to 90% lower").max(100, "Up to 100% higher"),
  })
  .refine((r) => r.percent !== 0, "Enter how much to change the rate")
  // Bhara → mehenga, khaali → sasta (ulta galti se na ho)
  .refine((r) => (r.condition === "ABOVE" ? r.percent > 0 : r.percent < 0), "When busy the rate should go up (+), when quiet it should go down (−)");

// POST — naya rule
export async function POST(request: Request) {
  try {
    const auth = await requireAuth("rooms");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const parsed = ruleSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError(parsed.error.issues[0]?.message || "Invalid rule", 400);
    const d = parsed.data;
    if (d.roomTypeId && !(await db.roomType.findFirst({ where: { id: d.roomTypeId, outletId: ctx.outletId } }))) return jsonError("Room type not found", 404);
    if ((await db.pricingRule.count({ where: { outletId: ctx.outletId } })) >= 30) return jsonError("You can have up to 30 rules", 400);
    const rule = await db.pricingRule.create({
      data: { restaurantId: ctx.restaurantId, outletId: ctx.outletId, roomTypeId: d.roomTypeId, condition: d.condition, occupancy: d.occupancy, percent: d.percent },
    });
    return NextResponse.json({ success: true, data: rule });
  } catch (error) {
    console.error("Pricing rules POST error:", error);
    return jsonError("Something went wrong", 500);
  }
}

const patchSchema = z.object({ id: z.string().uuid(), isActive: z.boolean() });

// PATCH — on / off
export async function PATCH(request: Request) {
  try {
    const auth = await requireAuth("rooms");
    if (auth.error) return auth.error;
    const parsed = patchSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError("Invalid request", 400);
    const res = await db.pricingRule.updateMany({ where: { id: parsed.data.id, outletId: auth.ctx.outletId }, data: { isActive: parsed.data.isActive } });
    if (!res.count) return jsonError("Rule not found", 404);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Pricing rules PATCH error:", error);
    return jsonError("Something went wrong", 500);
  }
}

// DELETE ?id= — hatao (pehle ki bookings ka rate nahi badalta)
export async function DELETE(request: Request) {
  try {
    const auth = await requireAuth("rooms");
    if (auth.error) return auth.error;
    const id = new URL(request.url).searchParams.get("id") || "";
    const res = await db.pricingRule.deleteMany({ where: { id, outletId: auth.ctx.outletId } });
    if (!res.count) return jsonError("Rule not found", 404);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Pricing rules DELETE error:", error);
    return jsonError("Something went wrong", 500);
  }
}
