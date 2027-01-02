import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { jsonError, requireAuth } from "@/lib/api";
import { ACTIVE_BOOKING } from "@/lib/hotel";
import { HOURLY_ACTIVE } from "@/lib/hotel/hourly-clash";
import { otaCountsChanged } from "@/lib/hotel/ota-counts";
import { TAX_SELECT, readTax } from "@/lib/hotel/tax";

// Rooms + room types — setup page, housekeeping aur booking form sab yahi padhte hain
export async function GET() {
  try {
    const auth = await requireAuth("housekeeping");
    if (auth.error) return auth.error;
    const { ctx } = auth;

    const [roomTypes, rooms, hotel] = await Promise.all([
      db.roomType.findMany({
        where: { outletId: ctx.outletId, isActive: true },
        orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      }),
      db.room.findMany({
        where: { outletId: ctx.outletId, isActive: true },
        select: { id: true, number: true, floor: true, status: true, statusUpdatedAt: true, note: true, roomTypeId: true },
      }),
      db.restaurant.findUnique({ where: { id: ctx.restaurantId }, select: TAX_SELECT }),
    ]);

    // "101" < "102" < "1001" — number ke hisaab se
    rooms.sort((a, b) => a.number.localeCompare(b.number, undefined, { numeric: true }));

    return NextResponse.json({
      success: true,
      data: {
        roomTypes: roomTypes.map((t) => ({
          id: t.id,
          name: t.name,
          baseRate: Number(t.baseRate),
          maxAdults: t.maxAdults,
          maxChildren: t.maxChildren,
          extraBedRate: Number(t.extraBedRate),
          weekendRate: t.weekendRate == null ? null : Number(t.weekendRate),
          cpRate: t.cpRate == null ? null : Number(t.cpRate),
          mapRate: t.mapRate == null ? null : Number(t.mapRate),
          apRate: t.apRate == null ? null : Number(t.apRate),
          amenities: t.amenities,
          description: t.description,
        })),
        rooms,
        // Booking form — GST ka andaaza aur Advanced billing (gross tariff ka bantwara)
        tax: readTax(hotel),
      },
    });
  } catch (error) {
    console.error("Get rooms error:", error);
    return jsonError("Something went wrong", 500);
  }
}

// "101-110" ya "101, 102, 201" — ek baar mein kai rooms
function expandNumbers(input: string): string[] | null {
  const out: string[] = [];
  for (const part of input.split(",").map((p) => p.trim()).filter(Boolean)) {
    const range = part.match(/^(\d+)\s*-\s*(\d+)$/);
    if (range) {
      const [from, to] = [Number(range[1]), Number(range[2])];
      if (to < from || to - from > 200) return null;
      for (let i = from; i <= to; i++) out.push(String(i));
    } else {
      if (part.length > 12) return null;
      out.push(part);
    }
  }
  return out.length > 0 && out.length <= 300 ? Array.from(new Set(out)) : null;
}

const addSchema = z.object({
  roomTypeId: z.string().min(1, "Please choose a room type"),
  numbers: z.string().trim().min(1, "Please enter room numbers").max(500),
  floor: z.string().trim().max(20).optional().nullable(),
});

export async function POST(request: Request) {
  try {
    const auth = await requireAuth("rooms");
    if (auth.error) return auth.error;
    const { ctx } = auth;

    const parsed = addSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError(parsed.error.issues[0]?.message || "Invalid details", 400);
    const { roomTypeId, numbers, floor } = parsed.data;

    const type = await db.roomType.findFirst({ where: { id: roomTypeId, outletId: ctx.outletId, isActive: true } });
    if (!type) return jsonError("Room type not found", 404);

    const list = expandNumbers(numbers);
    if (!list) return jsonError("Room numbers look wrong. Use like 101-110 or 101, 102, 201", 400);

    const taken = await db.room.findMany({
      where: { outletId: ctx.outletId, isActive: true, number: { in: list } },
      select: { number: true },
    });
    if (taken.length) return jsonError(`Room ${taken.map((t) => t.number).join(", ")} already exists`, 409);

    await db.room.createMany({
      data: list.map((number) => ({
        restaurantId: ctx.restaurantId,
        outletId: ctx.outletId,
        roomTypeId: type.id,
        number,
        floor: floor || null,
      })),
    });
    // Room ki ginti badli — OTA par ginti (haath wali) dobara
    otaCountsChanged(ctx.outletId);
    return NextResponse.json({ success: true, data: { added: list.length } });
  } catch (error) {
    console.error("Add rooms error:", error);
    return jsonError("Something went wrong", 500);
  }
}

const editSchema = z.object({
  roomId: z.string().min(1),
  number: z.string().trim().min(1).max(12).optional(),
  floor: z.string().trim().max(20).optional().nullable(),
  roomTypeId: z.string().min(1).optional(),
});

export async function PATCH(request: Request) {
  try {
    const auth = await requireAuth("rooms");
    if (auth.error) return auth.error;
    const { ctx } = auth;

    const parsed = editSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError(parsed.error.issues[0]?.message || "Invalid details", 400);
    const d = parsed.data;

    const room = await db.room.findFirst({ where: { id: d.roomId, outletId: ctx.outletId, isActive: true } });
    if (!room) return jsonError("Room not found", 404);

    if (d.number && d.number !== room.number) {
      const dup = await db.room.findFirst({ where: { outletId: ctx.outletId, isActive: true, number: d.number } });
      if (dup) return jsonError(`Room ${d.number} already exists`, 409);
    }
    if (d.roomTypeId) {
      const type = await db.roomType.findFirst({ where: { id: d.roomTypeId, outletId: ctx.outletId, isActive: true } });
      if (!type) return jsonError("Room type not found", 404);
    }

    const updated = await db.room.update({
      where: { id: room.id },
      data: {
        number: d.number,
        floor: d.floor === undefined ? undefined : d.floor || null,
        roomTypeId: d.roomTypeId,
      },
    });
    // Room ki ginti badli — OTA par ginti (haath wali) dobara
    otaCountsChanged(ctx.outletId);
    return NextResponse.json({ success: true, data: updated });
  } catch (error) {
    console.error("Update room error:", error);
    return jsonError("Something went wrong", 500);
  }
}

// Soft delete — chalu ya aage ki booking ho toh nahi
export async function DELETE(request: Request) {
  try {
    const auth = await requireAuth("rooms");
    if (auth.error) return auth.error;
    const { ctx } = auth;

    const roomId = new URL(request.url).searchParams.get("roomId") || "";
    const room = await db.room.findFirst({ where: { id: roomId, outletId: ctx.outletId, isActive: true } });
    if (!room) return jsonError("Room not found", 404);

    const busy = await db.booking.count({ where: { roomId: room.id, status: { in: [...ACTIVE_BOOKING] } } });
    if (busy > 0) return jsonError("This room has a current or upcoming booking. Move or cancel it first.", 400);
    // Ghante wala guest (hourly stay) — abhi ruka ya aane wala
    const hourly = await db.hourlyStay.count({ where: { roomId: room.id, status: { in: [...HOURLY_ACTIVE] } } });
    if (hourly > 0) return jsonError("This room has a current or upcoming hourly stay. Check it out or cancel it first.", 400);

    await db.room.update({ where: { id: room.id }, data: { isActive: false } });
    // Room ki ginti badli — OTA par ginti (haath wali) dobara
    otaCountsChanged(ctx.outletId);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Delete room error:", error);
    return jsonError("Something went wrong", 500);
  }
}
