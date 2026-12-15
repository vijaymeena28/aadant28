import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { jsonError, requireAuth } from "@/lib/api";
import { otaCountsChanged } from "@/lib/hotel/ota-counts";

// Room types (Deluxe / AC / Suite) — rate aur capacity. List /api/rooms deta hai.

// Edit (PATCH) mein sirf bheje gaye khaane badlein — isliye base mein default nahi (zod 4 .partial() ke andar bhi default bhar deta hai); default sirf naya banate waqt
const base = z.object({
  name: z.string().trim().min(1, "Please enter a room type name").max(60),
  baseRate: z.coerce.number().min(0, "Rate cannot be negative").max(500000),
  maxAdults: z.coerce.number().int().min(1).max(20),
  maxChildren: z.coerce.number().int().min(0).max(20),
  extraBedRate: z.coerce.number().min(0).max(100000),
  // Khaali = weekend pe bhi normal rate
  weekendRate: z.union([z.literal(""), z.null(), z.coerce.number().min(0).max(500000)]).optional(),
  // Meal plan — har guest har raat ka extra; khaali = woh plan nahi
  cpRate: z.union([z.literal(""), z.null(), z.coerce.number().min(0).max(100000)]).optional(),
  mapRate: z.union([z.literal(""), z.null(), z.coerce.number().min(0).max(100000)]).optional(),
  apRate: z.union([z.literal(""), z.null(), z.coerce.number().min(0).max(100000)]).optional(),
  amenities: z.array(z.string().trim().min(1).max(30)).max(20),
  description: z.string().trim().max(300).optional().nullable(),
});
const schema = base.extend({
  maxAdults: base.shape.maxAdults.default(2),
  maxChildren: base.shape.maxChildren.default(1),
  extraBedRate: base.shape.extraBedRate.default(0),
  amenities: base.shape.amenities.default([]),
});

export async function POST(request: Request) {
  try {
    const auth = await requireAuth("rooms");
    if (auth.error) return auth.error;
    const { ctx } = auth;

    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError(parsed.error.issues[0]?.message || "Invalid details", 400);
    const d = parsed.data;

    const count = await db.roomType.count({ where: { outletId: ctx.outletId } });
    const roomType = await db.roomType.create({
      data: {
        restaurantId: ctx.restaurantId,
        outletId: ctx.outletId,
        name: d.name,
        baseRate: d.baseRate,
        maxAdults: d.maxAdults,
        maxChildren: d.maxChildren,
        extraBedRate: d.extraBedRate,
        weekendRate: typeof d.weekendRate === "number" ? d.weekendRate : null,
        cpRate: typeof d.cpRate === "number" ? d.cpRate : null,
        mapRate: typeof d.mapRate === "number" ? d.mapRate : null,
        apRate: typeof d.apRate === "number" ? d.apRate : null,
        amenities: Array.from(new Set(d.amenities)),
        description: d.description || null,
        sortOrder: count + 1,
      },
    });
    // Room ki ginti badli — OTA par ginti (haath wali) dobara
    otaCountsChanged(ctx.outletId);
    return NextResponse.json({ success: true, data: roomType });
  } catch (error) {
    console.error("Create room type error:", error);
    return jsonError("Something went wrong", 500);
  }
}

export async function PATCH(request: Request) {
  try {
    const auth = await requireAuth("rooms");
    if (auth.error) return auth.error;
    const { ctx } = auth;

    const body = await request.json().catch(() => null);
    const parsed = base.partial().safeParse(body);
    if (!parsed.success) return jsonError(parsed.error.issues[0]?.message || "Invalid details", 400);
    const d = parsed.data;

    const existing = await db.roomType.findFirst({
      where: { id: String(body?.roomTypeId ?? ""), outletId: ctx.outletId, isActive: true },
    });
    if (!existing) return jsonError("Room type not found", 404);

    // Rate badla toh sirf nayi bookings pe lagega — purani booking ka rate us mein save hai
    const updated = await db.roomType.update({
      where: { id: existing.id },
      data: {
        name: d.name,
        baseRate: d.baseRate,
        maxAdults: d.maxAdults,
        maxChildren: d.maxChildren,
        extraBedRate: d.extraBedRate,
        weekendRate: d.weekendRate === undefined ? undefined : typeof d.weekendRate === "number" ? d.weekendRate : null,
        cpRate: d.cpRate === undefined ? undefined : typeof d.cpRate === "number" ? d.cpRate : null,
        mapRate: d.mapRate === undefined ? undefined : typeof d.mapRate === "number" ? d.mapRate : null,
        apRate: d.apRate === undefined ? undefined : typeof d.apRate === "number" ? d.apRate : null,
        amenities: d.amenities ? Array.from(new Set(d.amenities)) : undefined,
        description: d.description === undefined ? undefined : d.description || null,
      },
    });
    // Room ki ginti badli — OTA par ginti (haath wali) dobara
    otaCountsChanged(ctx.outletId);
    return NextResponse.json({ success: true, data: updated });
  } catch (error) {
    console.error("Update room type error:", error);
    return jsonError("Something went wrong", 500);
  }
}

// Soft delete — pehle is type ke rooms hatao
export async function DELETE(request: Request) {
  try {
    const auth = await requireAuth("rooms");
    if (auth.error) return auth.error;
    const { ctx } = auth;

    const id = new URL(request.url).searchParams.get("roomTypeId") || "";
    const existing = await db.roomType.findFirst({
      where: { id, outletId: ctx.outletId, isActive: true },
      include: { _count: { select: { rooms: { where: { isActive: true } } } } },
    });
    if (!existing) return jsonError("Room type not found", 404);
    if (existing._count.rooms > 0) return jsonError("Please delete or move all rooms of this type first", 400);

    await db.roomType.update({ where: { id: existing.id }, data: { isActive: false } });
    // Room ki ginti badli — OTA par ginti (haath wali) dobara
    otaCountsChanged(ctx.outletId);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Delete room type error:", error);
    return jsonError("Something went wrong", 500);
  }
}
