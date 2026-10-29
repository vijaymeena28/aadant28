import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireAuth, jsonError } from "@/lib/api";

// Membership plans — Monthly / Quarterly / Yearly / custom. Purane member ka hisaab snapshot mein hai, isliye plan badalna safe.

const planSchema = z.object({
  name: z.string().trim().min(1).max(80),
  category: z.string().trim().min(1).max(40).default("Gym"),
  durationDays: z.number().int().min(1).max(3660),
  price: z.number().min(0).max(10_000_000),
  admissionFee: z.number().min(0).max(1_000_000).default(0),
  ptSessions: z.number().int().min(0).max(1000).default(0),
  maxFreezeDays: z.number().int().min(0).max(365).default(0),
  isActive: z.boolean().default(true),
});

// Members bhi plan ki list dekhte hain (renew), isliye "members" access se padh sakte hain
export async function GET() {
  try {
    const auth = await requireAuth("members");
    if (auth.error) return auth.error;
    const plans = await db.gymPlan.findMany({
      where: { outletId: auth.ctx.outletId },
      orderBy: [{ isActive: "desc" }, { sortOrder: "asc" }, { durationDays: "asc" }],
    });
    return NextResponse.json({ success: true, data: plans });
  } catch (error) {
    console.error("Gym plans GET error:", error);
    return jsonError("Something went wrong", 500);
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireAuth("settings");
    if (auth.error) return auth.error;
    const parsed = planSchema.safeParse(await request.json());
    if (!parsed.success) return jsonError("Please fill plan name, days and price correctly", 400);
    const count = await db.gymPlan.count({ where: { outletId: auth.ctx.outletId } });
    const plan = await db.gymPlan.create({
      data: { ...parsed.data, restaurantId: auth.ctx.restaurantId, outletId: auth.ctx.outletId, sortOrder: count },
    });
    return NextResponse.json({ success: true, data: plan });
  } catch (error) {
    console.error("Gym plans POST error:", error);
    return jsonError("Something went wrong", 500);
  }
}

export async function PATCH(request: Request) {
  try {
    const auth = await requireAuth("settings");
    if (auth.error) return auth.error;
    const body = await request.json();
    const parsed = planSchema.partial().safeParse(body);
    if (!parsed.success || typeof body.id !== "string") return jsonError("Invalid plan", 400);
    const res = await db.gymPlan.updateMany({ where: { id: body.id, outletId: auth.ctx.outletId }, data: parsed.data });
    if (!res.count) return jsonError("Plan not found", 404);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Gym plans PATCH error:", error);
    return jsonError("Something went wrong", 500);
  }
}

// Delete — plan ko band karte hain (purane members ka record isi naam se rehta hai)
export async function DELETE(request: Request) {
  try {
    const auth = await requireAuth("settings");
    if (auth.error) return auth.error;
    const id = new URL(request.url).searchParams.get("id") || "";
    await db.gymPlan.deleteMany({ where: { id, outletId: auth.ctx.outletId } });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Gym plans DELETE error:", error);
    return jsonError("Something went wrong", 500);
  }
}
