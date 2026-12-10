// SHARED (restaurant + hotel) — admin: coupon codes banao, badlo, on/off; kisne use kiya
import { NextResponse } from "next/server";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/admin";
import { logAdmin } from "@/lib/admin-log";
import { normalizeCoupon } from "@/lib/plan-pricing";
import { revalidatePublicPages } from "@/lib/public-pages";

function jsonError(error: string, status: number) {
  return NextResponse.json({ success: false, error }, { status });
}

// GET — Saare coupons + kitni baar use hue + plans (form ke liye)
export async function GET() {
  try {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;

    const [coupons, plans] = await Promise.all([
      db.coupon.findMany({
        orderBy: { createdAt: "desc" },
        take: 200,
        include: {
          subscriptions: {
            where: { status: "ACTIVE" },
            orderBy: { createdAt: "desc" },
            select: { userId: true, amount: true, discount: true, createdAt: true, product: true },
          },
        },
      }),
      db.plan.findMany({ orderBy: [{ product: "asc" }, { sortOrder: "asc" }], select: { id: true, displayName: true, product: true, isActive: true } }),
    ]);

    const userIds = Array.from(new Set(coupons.flatMap((c) => c.subscriptions.map((s) => s.userId))));
    const users = userIds.length ? await db.user.findMany({ where: { id: { in: userIds } }, select: { id: true, name: true, email: true } }) : [];
    const userMap = new Map(users.map((u) => [u.id, u]));

    return NextResponse.json({
      success: true,
      data: {
        plans,
        coupons: coupons.map((c) => ({
          id: c.id,
          code: c.code,
          product: c.product,
          planIds: c.planIds,
          discountType: c.discountType,
          value: Number(c.value),
          maxDiscount: c.maxDiscount == null ? null : Number(c.maxDiscount),
          maxUses: c.maxUses,
          oncePerUser: c.oncePerUser,
          showOnWebsite: c.showOnWebsite,
          bannerText: c.bannerText,
          startsAt: c.startsAt,
          endsAt: c.endsAt,
          isActive: c.isActive,
          note: c.note,
          createdAt: c.createdAt,
          usedCount: c.subscriptions.length,
          totalDiscount: c.subscriptions.reduce((sum, s) => sum + Number(s.discount ?? 0), 0),
          uses: c.subscriptions.map((s) => ({
            name: userMap.get(s.userId)?.name ?? "—",
            email: userMap.get(s.userId)?.email ?? "—",
            amount: Number(s.amount),
            product: s.product,
            at: s.createdAt,
          })),
        })),
      },
    });
  } catch (error) {
    console.error("Admin coupons error:", error);
    return jsonError("Something went wrong", 500);
  }
}

const couponFields = z
  .object({
    code: z
      .string()
      .trim()
      .min(3, "Code must be at least 3 characters")
      .max(30)
      .transform(normalizeCoupon)
      .refine((c) => /^[A-Z0-9_-]+$/.test(c), "Use only letters, numbers, - and _"),
    product: z.enum(["RESTAURANT", "HOTEL", "BILLIARD", "GYM"]).nullable(),
    planIds: z.array(z.string().min(1)).max(50).default([]),
    discountType: z.enum(["PERCENT", "FLAT"]),
    value: z.number().positive("Enter the discount"),
    maxDiscount: z.number().positive().optional().nullable(),
    maxUses: z.number().int().min(1).max(1_000_000).optional().nullable(),
    oncePerUser: z.boolean().default(true),
    // Landing / pricing pe patti — event ka naam (Diwali Offer, Holi Sale...)
    showOnWebsite: z.boolean().default(false),
    bannerText: z.string().trim().max(60).optional().nullable(),
    startsAt: z.string().datetime().optional().nullable(),
    endsAt: z.string().datetime().optional().nullable(),
    note: z.string().trim().max(200).optional().nullable(),
  })
  .refine((d) => d.discountType !== "PERCENT" || d.value <= 100, { message: "Percent discount cannot be more than 100", path: ["value"] })
  .refine((d) => !d.startsAt || !d.endsAt || new Date(d.startsAt) < new Date(d.endsAt), { message: "End date must be after the start date", path: ["endsAt"] });

const actionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("create"), coupon: couponFields }),
  z.object({ action: z.literal("update"), couponId: z.string().min(1), coupon: couponFields }),
  z.object({ action: z.literal("setActive"), couponId: z.string().min(1), isActive: z.boolean() }),
]);

export async function POST(request: Request) {
  try {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;

    const parsed = actionSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError(parsed.error.issues[0]?.message || "Invalid request", 400);
    const body = parsed.data;

    if (body.action === "setActive") {
      const updated = await db.coupon.updateMany({ where: { id: body.couponId }, data: { isActive: body.isActive } });
      if (updated.count === 0) return jsonError("Coupon not found", 404);
      await logAdmin(request, auth.admin.id, body.isActive ? "COUPON_ON" : "COUPON_OFF", "Coupon", body.couponId);
      revalidatePublicPages();
      return NextResponse.json({ success: true });
    }

    const c = body.coupon;
    // Chune hue plans usi app ke hon (coupon dono ka ho toh koi bhi)
    if (c.planIds.length) {
      const plans = await db.plan.findMany({ where: { id: { in: c.planIds } }, select: { product: true } });
      if (plans.length !== c.planIds.length) return jsonError("A selected plan was not found", 400);
      if (c.product && plans.some((p) => p.product !== c.product)) return jsonError("Selected plans must belong to the chosen app", 400);
    }
    const data = {
      code: c.code,
      product: c.product,
      planIds: c.planIds,
      discountType: c.discountType,
      value: c.value,
      maxDiscount: c.discountType === "PERCENT" ? c.maxDiscount ?? null : null,
      maxUses: c.maxUses ?? null,
      oncePerUser: c.oncePerUser,
      showOnWebsite: c.showOnWebsite,
      bannerText: c.bannerText || null,
      startsAt: c.startsAt ? new Date(c.startsAt) : null,
      endsAt: c.endsAt ? new Date(c.endsAt) : null,
      note: c.note || null,
    };

    try {
      if (body.action === "create") {
        const created = await db.coupon.create({ data: { ...data, createdBy: auth.admin.email } });
        await logAdmin(request, auth.admin.id, "COUPON_CREATE", "Coupon", created.id, data);
        revalidatePublicPages();
        return NextResponse.json({ success: true, data: { id: created.id, code: created.code } });
      }
      const updated = await db.coupon.updateMany({ where: { id: body.couponId }, data });
      if (updated.count === 0) return jsonError("Coupon not found", 404);
      await logAdmin(request, auth.admin.id, "COUPON_EDIT", "Coupon", body.couponId, data);
      revalidatePublicPages();
      return NextResponse.json({ success: true });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") return jsonError(`Code ${c.code} already exists`, 400);
      throw err;
    }
  } catch (error) {
    console.error("Admin coupon save error:", error);
    return jsonError("Something went wrong", 500);
  }
}
