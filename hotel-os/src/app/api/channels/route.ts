import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { jsonError, requireAuth } from "@/lib/api";
import { appOrigin, newToken } from "@/lib/hotel/requests";
import { syncImport } from "@/lib/hotel/ical";
import { otaCountsChanged } from "@/lib/hotel/ota-counts";

// OTA calendar sync — har room ka export link (OTA ko do) + OTA ke import link (unki booking yahan room block kare)
export async function GET(request: Request) {
  try {
    const auth = await requireAuth("rooms");
    if (auth.error) return auth.error;
    const { ctx } = auth;

    // Jin rooms ka export link nahi bana — bana do (ye link sirf OTA ko dena hai)
    const missing = await db.room.findMany({ where: { outletId: ctx.outletId, isActive: true, icalToken: null }, select: { id: true } });
    // Ek transaction mein (pehle har room ka alag round-trip — 200 rooms pe second lagte the)
    if (missing.length) await db.$transaction(missing.map((r) => db.room.update({ where: { id: r.id }, data: { icalToken: newToken(12) } })));

    const [rooms, imports, blocks] = await Promise.all([
      db.room.findMany({ where: { outletId: ctx.outletId, isActive: true }, select: { id: true, number: true, icalToken: true, roomType: { select: { name: true } } } }),
      db.roomCalendarImport.findMany({ where: { outletId: ctx.outletId }, orderBy: { createdAt: "asc" } }),
      db.externalBlock.groupBy({ by: ["importId"], where: { end: { gte: new Date() } }, _count: { _all: true } }),
    ]);
    rooms.sort((a, b) => a.number.localeCompare(b.number, undefined, { numeric: true }));
    const origin = appOrigin(request);
    return NextResponse.json({
      success: true,
      data: rooms.map((r) => ({
        id: r.id,
        number: r.number,
        roomType: r.roomType.name,
        exportUrl: `${origin}/hotel/api/public/ical/${r.icalToken}.ics`,
        imports: imports
          .filter((i) => i.roomId === r.id)
          .map((i) => ({ id: i.id, name: i.name, url: i.url, lastSyncAt: i.lastSyncAt, lastError: i.lastError, upcoming: blocks.find((b) => b.importId === i.id)?._count._all ?? 0 })),
      })),
    });
  } catch (error) {
    console.error("Channels error:", error);
    return jsonError("Something went wrong", 500);
  }
}

const addSchema = z.object({
  roomId: z.string().min(1),
  name: z.string().trim().min(2, "Which site? e.g. Airbnb").max(40),
  url: z.string().trim().url("Paste the full calendar link").max(1000).refine((u) => /^https?:\/\//i.test(u), "Link must start with https://"),
});

// Naya import link — turant ek baar sync
export async function POST(request: Request) {
  try {
    const auth = await requireAuth("rooms");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const parsed = addSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError(parsed.error.issues[0]?.message || "Invalid details", 400);
    const d = parsed.data;
    const room = await db.room.findFirst({ where: { id: d.roomId, outletId: ctx.outletId, isActive: true }, select: { id: true } });
    if (!room) return jsonError("Room not found", 404);
    if ((await db.roomCalendarImport.count({ where: { roomId: room.id } })) >= 5) return jsonError("At most 5 sites per room", 400);
    const imp = await db.roomCalendarImport.create({ data: { restaurantId: ctx.restaurantId, outletId: ctx.outletId, roomId: room.id, name: d.name, url: d.url.replace(/^webcal:/i, "https:") } });
    const r = await syncImport(imp.id);
    // Room ki ginti badli — OTA par ginti (haath wali) dobara
    otaCountsChanged(ctx.outletId);
    return NextResponse.json({ success: true, data: r });
  } catch (error) {
    console.error("Add calendar import error:", error);
    return jsonError("Something went wrong", 500);
  }
}

// Sync abhi — { id } ek, ya {} is property ke saare
export async function PATCH(request: Request) {
  try {
    const auth = await requireAuth("rooms");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const body = await request.json().catch(() => ({}));
    const list = await db.roomCalendarImport.findMany({ where: { outletId: ctx.outletId, ...(body?.id ? { id: String(body.id) } : {}) }, select: { id: true } });
    let ok = 0;
    const errors: string[] = [];
    for (const i of list) {
      const r = await syncImport(i.id);
      if (r.ok) ok++;
      else errors.push(r.error ?? "failed");
    }
    // Room ki ginti badli — OTA par ginti (haath wali) dobara
    otaCountsChanged(ctx.outletId);
    return NextResponse.json({ success: true, data: { ok, failed: errors.length } });
  } catch (error) {
    console.error("Sync calendars error:", error);
    return jsonError("Something went wrong", 500);
  }
}

export async function DELETE(request: Request) {
  try {
    const auth = await requireAuth("rooms");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const id = new URL(request.url).searchParams.get("id") || "";
    const imp = await db.roomCalendarImport.findFirst({ where: { id, outletId: ctx.outletId }, select: { id: true } });
    if (!imp) return jsonError("Not found", 404);
    await db.$transaction([db.externalBlock.deleteMany({ where: { importId: imp.id } }), db.roomCalendarImport.delete({ where: { id: imp.id } })]);
    // Room ki ginti badli — OTA par ginti (haath wali) dobara
    otaCountsChanged(ctx.outletId);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Delete calendar import error:", error);
    return jsonError("Something went wrong", 500);
  }
}
