import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireAuth, jsonError } from "@/lib/api";
import { HR_MANAGERS, isValidDate } from "@/lib/hr";

async function guard() {
  const auth = await requireAuth("hr");
  if (auth.error) return { error: auth.error };
  if (!HR_MANAGERS.includes(auth.ctx.role)) return { error: jsonError("Only the owner or manager can manage shifts", 403) };
  return { ctx: auth.ctx };
}

// GET ?from=YYYY-MM-DD — 7 din ka roster
export async function GET(request: Request) {
  try {
    const g = await guard();
    if (g.error) return g.error;
    const from = new URL(request.url).searchParams.get("from") || "";
    if (!isValidDate(from)) return jsonError("Please choose a start date", 400);
    const start = new Date(`${from}T00:00:00Z`);
    const dates = Array.from({ length: 7 }, (_, i) => new Date(start.getTime() + i * 86400000).toISOString().slice(0, 10));

    const assignments = await db.shiftAssignment.findMany({
      where: { date: { in: dates }, staff: { restaurantId: g.ctx.restaurantId } },
    });
    return NextResponse.json({
      success: true,
      data: { dates, assignments: assignments.map((a) => ({ staffId: a.staffId, date: a.date, shiftId: a.shiftId })) },
    });
  } catch (error) {
    console.error("Get roster error:", error);
    return jsonError("Something went wrong", 500);
  }
}

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use time like 09:00");
const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("create"), name: z.string().trim().min(2).max(30), startTime: time, endTime: time }),
  z.object({ action: z.literal("delete"), shiftId: z.string().min(1) }),
  // Roster: staff + din → shift (null = hatao)
  z.object({ action: z.literal("assign"), staffId: z.string().min(1), date: z.string().refine(isValidDate), shiftId: z.string().nullable() }),
]);

export async function POST(request: Request) {
  try {
    const g = await guard();
    if (g.error) return g.error;
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError(parsed.error.issues[0]?.message || "Invalid request", 400);
    const b = parsed.data;

    if (b.action === "create") {
      const s = await db.shift.create({ data: { restaurantId: g.ctx.restaurantId, name: b.name, startTime: b.startTime, endTime: b.endTime } });
      return NextResponse.json({ success: true, data: { id: s.id } });
    }
    if (b.action === "delete") {
      const res = await db.shift.updateMany({ where: { id: b.shiftId, restaurantId: g.ctx.restaurantId }, data: { isActive: false } });
      if (res.count === 0) return jsonError("Shift not found", 404);
      await db.shiftAssignment.deleteMany({ where: { shiftId: b.shiftId } });
      return NextResponse.json({ success: true });
    }

    const staff = await db.staffMember.findFirst({ where: { id: b.staffId, restaurantId: g.ctx.restaurantId } });
    if (!staff) return jsonError("Staff member not found", 404);
    if (b.shiftId === null) {
      await db.shiftAssignment.deleteMany({ where: { staffId: b.staffId, date: b.date } });
    } else {
      const shift = await db.shift.findFirst({ where: { id: b.shiftId, restaurantId: g.ctx.restaurantId, isActive: true } });
      if (!shift) return jsonError("Shift not found", 404);
      await db.shiftAssignment.upsert({
        where: { staffId_date: { staffId: b.staffId, date: b.date } },
        update: { shiftId: shift.id },
        create: { staffId: b.staffId, date: b.date, shiftId: shift.id },
      });
    }
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Shift error:", error);
    return jsonError("Something went wrong", 500);
  }
}
