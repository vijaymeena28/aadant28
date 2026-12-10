// SHARED (restaurant + hotel) — admin: plans banao / badlo (naam, price, din, features, offer, on/off)
import { NextResponse } from "next/server";
import { z } from "zod";
import { randomBytes } from "node:crypto";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/admin";
import { logAdmin } from "@/lib/admin-log";
import { revalidatePublicPages } from "@/lib/public-pages";

function jsonError(error: string, status: number) {
  return NextResponse.json({ success: false, error }, { status });
}

// GET — Saare plans (band wale bhi) + kitne log abhi us plan pe hain
export async function GET() {
  try {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;

    const now = new Date();
    const [plans, activeCounts] = await Promise.all([
      db.plan.findMany({ orderBy: [{ product: "asc" }, { sortOrder: "asc" }] }),
      db.subscription.groupBy({ by: ["planId"], where: { status: "ACTIVE", endDate: { gt: now } }, _count: true }),
    ]);
    const countMap = new Map(activeCounts.map((c) => [c.planId, c._count]));

    return NextResponse.json({
      success: true,
      data: {
        plans: plans.map((p) => ({
          id: p.id,
          product: p.product,
          displayName: p.displayName,
          description: p.description,
          price: Number(p.price),
          duration: p.duration,
          isActive: p.isActive,
          sortOrder: p.sortOrder,
          features: Array.isArray(p.features) ? p.features.map(String) : [],
          offerPrice: p.offerPrice == null ? null : Number(p.offerPrice),
          offerLabel: p.offerLabel,
          offerEndsAt: p.offerEndsAt,
          activeSubscribers: countMap.get(p.id) ?? 0,
        })),
      },
    });
  } catch (error) {
    console.error("Admin plan list error:", error);
    return jsonError("Something went wrong", 500);
  }
}

const planFields = z
  .object({
    product: z.enum(["RESTAURANT", "HOTEL", "BILLIARD", "GYM"]),
    displayName: z.string().trim().min(2, "Enter a plan name").max(60),
    description: z.string().trim().max(160).optional().nullable(),
    price: z.number().min(1, "Price must be at least ₹1").max(1_000_000),
    duration: z.number().int().min(1, "Days must be at least 1").max(3650),
    sortOrder: z.number().int().min(0).max(1000).default(0),
    features: z.array(z.string().trim().min(1).max(100)).max(20).default([]),
    isActive: z.boolean().default(true),
    // Offer — khaali (null) = offer nahi
    offerPrice: z.number().min(1).max(1_000_000).optional().nullable(),
    offerLabel: z.string().trim().max(40).optional().nullable(),
    offerEndsAt: z.string().datetime().optional().nullable(),
  })
  .refine((d) => d.offerPrice == null || d.offerPrice < d.price, { message: "Offer price must be less than the normal price", path: ["offerPrice"] });

const actionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("create"), plan: planFields }),
  z.object({ action: z.literal("update"), planId: z.string().min(1), plan: planFields }),
]);

export async function POST(request: Request) {
  try {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;

    const parsed = actionSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError(parsed.error.issues[0]?.message || "Invalid request", 400);
    const body = parsed.data;
    const p = body.plan;

    const data = {
      product: p.product,
      displayName: p.displayName,
      description: p.description || null,
      price: p.price,
      duration: p.duration,
      sortOrder: p.sortOrder,
      features: p.features,
      isActive: p.isActive,
      offerPrice: p.offerPrice ?? null,
      offerLabel: p.offerPrice != null ? p.offerLabel || null : null,
      offerEndsAt: p.offerPrice != null && p.offerEndsAt ? new Date(p.offerEndsAt) : null,
    };

    if (body.action === "create") {
      // name unique chahiye — andar ka naam, kahin dikhta nahi
      const slug = p.displayName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 30) || "plan";
      const created = await db.plan.create({ data: { ...data, name: `${p.product.toLowerCase()}-${slug}-${randomBytes(3).toString("hex")}` } });
      await logAdmin(request, auth.admin.id, "PLAN_SETTING_CREATE", "Plan", created.id, data);
      revalidatePublicPages();
      return NextResponse.json({ success: true, data: { id: created.id } });
    }

    const existing = await db.plan.findUnique({ where: { id: body.planId } });
    if (!existing) return jsonError("Plan not found", 404);
    // Jis plan pe log pehle se hain uska app (restaurant/hotel) badalna gadbad karega
    if (existing.product !== p.product && (await db.subscription.count({ where: { planId: existing.id } })) > 0) {
      return jsonError("This plan already has subscriptions — create a new plan for the other app instead", 400);
    }
    await db.plan.update({ where: { id: existing.id }, data });
    // Pehle kya tha, ab kya hai — sirf badle hue khaane
    const before: Record<string, unknown> = {};
    const after: Record<string, unknown> = {};
    // Keemat database mein Decimal ("999") aati hai, form se number (999) — number ko number se milao
    const same = (a: unknown, b: unknown) => (typeof b === "number" ? a != null && Number(a) === b : JSON.stringify(a ?? null) === JSON.stringify(b ?? null));
    for (const [k, v] of Object.entries(data)) {
      const old = (existing as Record<string, unknown>)[k];
      if (!same(old, v)) {
        before[k] = old;
        after[k] = v;
      }
    }
    await logAdmin(request, auth.admin.id, "PLAN_SETTING_EDIT", "Plan", existing.id, { plan: existing.displayName, before, after });
    revalidatePublicPages();
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Admin plan save error:", error);
    return jsonError("Something went wrong", 500);
  }
}
