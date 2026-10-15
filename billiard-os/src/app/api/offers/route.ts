import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireAuth, jsonError, getOutlet } from "@/lib/api";
import { clearMenuCache } from "@/lib/menu-cache";
import { toOfferRule } from "@/lib/offers";

const DAY_MS = 86_400_000;
const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Time must be like 15:00");
const ymd = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be like 2026-10-20");

const offerSchema = z
  .object({
    name: z.string().trim().min(2, "Give the offer a name").max(60),
    discountType: z.enum(["PERCENT", "FLAT"]),
    value: z.coerce.number().positive("Discount must be more than 0"),
    maxDiscount: z.coerce.number().positive().nullable().optional(),
    scope: z.enum(["ALL", "CATEGORY", "ITEMS"]),
    categoryIds: z.array(z.string().max(100)).max(50).default([]),
    itemIds: z.array(z.string().max(100)).max(200).default([]),
    days: z.array(z.number().int().min(0).max(6)).min(1, "Pick at least one day").max(7),
    startTime: hhmm.nullable().optional(),
    endTime: hhmm.nullable().optional(),
    startDate: ymd.nullable().optional(),
    endDate: ymd.nullable().optional(),
    minBill: z.coerce.number().positive().nullable().optional(),
    isActive: z.boolean().default(true),
  })
  .refine((o) => o.discountType !== "PERCENT" || o.value <= 90, { message: "Percent discount can be at most 90%", path: ["value"] })
  .refine((o) => !!o.startTime === !!o.endTime, { message: "Set both start and end time (or neither)", path: ["endTime"] })
  .refine((o) => !(o.startDate && o.endDate) || o.startDate <= o.endDate, { message: "End date must be after start date", path: ["endDate"] })
  .refine((o) => o.scope !== "CATEGORY" || o.categoryIds.length > 0, { message: "Pick at least one category", path: ["categoryIds"] })
  .refine((o) => o.scope !== "ITEMS" || o.itemIds.length > 0, { message: "Pick at least one dish", path: ["itemIds"] });

type OfferInput = z.infer<typeof offerSchema>;

// Sirf apne outlet ki categories/dishes rakho
async function cleanTargets(input: OfferInput, outletId: string) {
  const [cats, items] = await Promise.all([
    input.scope === "CATEGORY" ? db.menuCategory.findMany({ where: { id: { in: input.categoryIds }, outletId }, select: { id: true } }) : [],
    input.scope === "ITEMS" ? db.menuItem.findMany({ where: { id: { in: input.itemIds }, outletId }, select: { id: true } }) : [],
  ]);
  return {
    name: input.name,
    discountType: input.discountType,
    value: input.value,
    maxDiscount: input.discountType === "PERCENT" ? input.maxDiscount ?? null : null,
    scope: input.scope,
    categoryIds: cats.map((c) => c.id),
    itemIds: items.map((i) => i.id),
    days: Array.from(new Set(input.days)).sort(),
    startTime: input.startTime ?? null,
    endTime: input.endTime ?? null,
    startDate: input.startDate ?? null,
    endDate: input.endDate ?? null,
    minBill: input.minBill ?? null,
    isActive: input.isActive,
  };
}

// GET — offers + menu (category/dish chunne ke liye) + pichhle 30 din mein kis offer se kitne order
export async function GET() {
  try {
    const auth = await requireAuth("offers");
    if (auth.error) return auth.error;
    const { restaurantId } = auth.ctx;
    const outlet = await getOutlet(restaurantId, auth.ctx.outletId);
    if (!outlet) return jsonError("Outlet not found", 404);

    const [offers, categories, usage] = await Promise.all([
      db.offer.findMany({ where: { restaurantId }, orderBy: { createdAt: "desc" } }),
      db.menuCategory.findMany({
        where: { outletId: outlet.id },
        orderBy: { sortOrder: "asc" },
        select: { id: true, name: true, items: { orderBy: { sortOrder: "asc" }, select: { id: true, name: true } } },
      }),
      db.order.groupBy({
        by: ["offerName"],
        where: { restaurantId, offerName: { not: null }, createdAt: { gte: new Date(Date.now() - 30 * DAY_MS) }, status: { notIn: ["CANCELLED", "AWAITING_PAYMENT"] } },
        _count: { _all: true },
        _sum: { discount: true, total: true },
      }),
    ]);

    return NextResponse.json({
      success: true,
      data: {
        offers: offers.map((o) => {
          const u = usage.find((x) => x.offerName === o.name);
          return { ...toOfferRule(o), usage: { orders: u?._count._all ?? 0, discount: Number(u?._sum.discount ?? 0), sales: Number(u?._sum.total ?? 0) } };
        }),
        categories,
      },
    });
  } catch (error) {
    console.error("Offers load error:", error);
    return jsonError("Something went wrong", 500);
  }
}

// POST — naya offer
export async function POST(request: Request) {
  try {
    const auth = await requireAuth("offers");
    if (auth.error) return auth.error;
    const { restaurantId } = auth.ctx;
    const parsed = offerSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError(parsed.error.issues[0]?.message || "Invalid offer", 400);
    const outlet = await getOutlet(restaurantId, auth.ctx.outletId);
    if (!outlet) return jsonError("Outlet not found", 404);
    if ((await db.offer.count({ where: { restaurantId } })) >= 30) return jsonError("You can have up to 30 offers. Delete old ones first.", 400);

    const offer = await db.offer.create({ data: { restaurantId, ...(await cleanTargets(parsed.data, outlet.id)) } });
    clearMenuCache(restaurantId);
    return NextResponse.json({ success: true, data: toOfferRule(offer) });
  } catch (error) {
    console.error("Offer create error:", error);
    return jsonError("Something went wrong", 500);
  }
}

// PATCH — { id, ...offer } poora badlo, ya { id, isActive } sirf chalu/band
export async function PATCH(request: Request) {
  try {
    const auth = await requireAuth("offers");
    if (auth.error) return auth.error;
    const { restaurantId } = auth.ctx;
    const body = await request.json().catch(() => null);
    const id = typeof body?.id === "string" ? body.id : "";
    const existing = id ? await db.offer.findFirst({ where: { id, restaurantId } }) : null;
    if (!existing) return jsonError("Offer not found", 404);

    if (Object.keys(body).length === 2 && typeof body.isActive === "boolean") {
      await db.offer.update({ where: { id }, data: { isActive: body.isActive } });
    } else {
      const parsed = offerSchema.safeParse(body);
      if (!parsed.success) return jsonError(parsed.error.issues[0]?.message || "Invalid offer", 400);
      const outlet = await getOutlet(restaurantId, auth.ctx.outletId);
      if (!outlet) return jsonError("Outlet not found", 404);
      await db.offer.update({ where: { id }, data: await cleanTargets(parsed.data, outlet.id) });
    }
    clearMenuCache(restaurantId);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Offer update error:", error);
    return jsonError("Something went wrong", 500);
  }
}

// DELETE ?id=
export async function DELETE(request: Request) {
  try {
    const auth = await requireAuth("offers");
    if (auth.error) return auth.error;
    const id = new URL(request.url).searchParams.get("id") || "";
    const deleted = await db.offer.deleteMany({ where: { id, restaurantId: auth.ctx.restaurantId } });
    if (!deleted.count) return jsonError("Offer not found", 404);
    clearMenuCache(auth.ctx.restaurantId);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Offer delete error:", error);
    return jsonError("Something went wrong", 500);
  }
}
