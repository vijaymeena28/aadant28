import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { jsonError, requireAuth } from "@/lib/api";
import { createdIn, readRange } from "@/lib/hotel/date-range";
import { createTicket } from "@/lib/hotel/tickets";
import { otaCountsChanged } from "@/lib/hotel/ota-counts";

// Maintenance tickets — view=open (OPEN + IN_PROGRESS) | done. ?count=1 — khule tickets ki ginti
export async function GET(request: Request) {
  try {
    const auth = await requireAuth("housekeeping");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const url = new URL(request.url);
    if (url.searchParams.get("count") === "1") {
      const open = await db.maintenanceTicket.count({ where: { outletId: ctx.outletId, status: { in: ["OPEN", "IN_PROGRESS"] } } });
      return NextResponse.json({ success: true, data: { open } });
    }
    const done = url.searchParams.get("view") === "done";
    const [rows, rooms, staff] = await Promise.all([
      db.maintenanceTicket.findMany({
        where: { outletId: ctx.outletId, ...createdIn(readRange(url)), status: done ? { in: ["DONE", "CANCELLED"] } : { in: ["OPEN", "IN_PROGRESS"] } },
        orderBy: done ? { updatedAt: "desc" } : [{ createdAt: "asc" }],
        take: 200,
      }),
      db.room.findMany({ where: { outletId: ctx.outletId, isActive: true }, select: { id: true, number: true } }),
      db.restaurantUser.findMany({ where: { restaurantId: ctx.restaurantId, isActive: true }, select: { userId: true, role: true, user: { select: { name: true } } } }),
    ]);
    const roomNo = (id: string | null) => rooms.find((r) => r.id === id)?.number ?? null;
    const person = (id: string | null) => staff.find((s) => s.userId === id)?.user.name ?? "";
    // Urgent pehle
    const rank: Record<string, number> = { URGENT: 0, NORMAL: 1, LOW: 2 };
    if (!done) rows.sort((a, b) => (rank[a.priority] ?? 1) - (rank[b.priority] ?? 1));

    rooms.sort((a, b) => a.number.localeCompare(b.number, undefined, { numeric: true }));
    return NextResponse.json({
      success: true,
      data: {
        tickets: rows.map((t) => ({
          id: t.id,
          ticketNumber: t.ticketNumber,
          roomId: t.roomId,
          roomNumber: roomNo(t.roomId),
          place: t.place,
          title: t.title,
          details: t.details,
          priority: t.priority,
          status: t.status,
          blocksRoom: t.blocksRoom,
          assignedToId: t.assignedToId,
          assignedTo: person(t.assignedToId),
          createdBy: person(t.createdById),
          cost: t.cost == null ? null : Number(t.cost),
          resolution: t.resolution,
          createdAt: t.createdAt,
          doneAt: t.doneAt,
        })),
        rooms,
        staff: staff.map((s) => ({ id: s.userId, name: s.user.name, role: s.role })),
      },
    });
  } catch (error) {
    console.error("List tickets error:", error);
    return jsonError("Something went wrong", 500);
  }
}

const schema = z.object({
  roomId: z.string().optional().nullable(),
  place: z.string().trim().max(60).optional(),
  title: z.string().trim().min(3, "What is the problem?").max(120),
  details: z.string().trim().max(500).optional(),
  priority: z.enum(["LOW", "NORMAL", "URGENT"]).default("NORMAL"),
  blocksRoom: z.boolean().default(false),
  assignedToId: z.string().optional().nullable(),
});

export async function POST(request: Request) {
  try {
    const auth = await requireAuth("housekeeping");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError(parsed.error.issues[0]?.message || "Invalid details", 400);
    const d = parsed.data;
    if (!d.roomId && !d.place) return jsonError("Choose a room or write the place", 400);
    if (d.roomId && !(await db.room.findFirst({ where: { id: d.roomId, outletId: ctx.outletId }, select: { id: true } }))) return jsonError("Room not found", 404);
    if (d.assignedToId && !(await db.restaurantUser.findFirst({ where: { userId: d.assignedToId, restaurantId: ctx.restaurantId }, select: { id: true } }))) {
      return jsonError("Staff member not found", 404);
    }
    const t = await db.$transaction((tx) => createTicket(tx, ctx, d));
    // Room ki ginti badli — OTA par ginti (haath wali) dobara
    otaCountsChanged(ctx.outletId);
    return NextResponse.json({ success: true, data: { ticketNumber: t.ticketNumber } });
  } catch (error) {
    console.error("Create ticket error:", error);
    return jsonError("Something went wrong", 500);
  }
}
