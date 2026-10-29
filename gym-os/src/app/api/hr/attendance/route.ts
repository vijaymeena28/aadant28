import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { gymSettings } from "@/lib/gym";
import { requireAuth, jsonError } from "@/lib/api";
import { HR_MANAGERS, isValidDate, isValidMonth, myStaffProfile } from "@/lib/hr";
import { todayKey } from "@/lib/time";

const STATUSES = ["PRESENT", "HALF_DAY", "ABSENT", "LEAVE", "WEEK_OFF"] as const;

// GET ?date=YYYY-MM-DD (us din sabki hazri) ya ?staffId=&month=YYYY-MM (ek staff ka mahina)
export async function GET(request: Request) {
  try {
    const auth = await requireAuth("hr");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    if (!HR_MANAGERS.includes(ctx.role)) return jsonError("Only the owner or manager can see all attendance", 403);

    const { searchParams } = new URL(request.url);
    const date = searchParams.get("date");
    const staffId = searchParams.get("staffId");
    const month = searchParams.get("month");

    if (staffId && month && isValidMonth(month)) {
      const staff = await db.staffMember.findFirst({ where: { id: staffId, restaurantId: ctx.restaurantId } });
      if (!staff) return jsonError("Staff member not found", 404);
      const rows = await db.attendance.findMany({ where: { staffId, date: { startsWith: month } }, orderBy: { date: "asc" } });
      return NextResponse.json({ success: true, data: rows.map((a) => ({ date: a.date, status: a.status, checkIn: a.checkIn, checkOut: a.checkOut, note: a.note })) });
    }

    if (!date || !isValidDate(date)) return jsonError("Please choose a date", 400);
    const [staff, shifts] = await Promise.all([
      db.staffMember.findMany({
        where: { restaurantId: ctx.restaurantId, isActive: true },
        include: { attendance: { where: { date } } },
        orderBy: { name: "asc" },
      }),
      db.shiftAssignment.findMany({ where: { date, staff: { restaurantId: ctx.restaurantId } }, include: { shift: { select: { name: true } } } }),
    ]);
    return NextResponse.json({
      success: true,
      data: staff.map((s) => ({
        staffId: s.id,
        name: s.name,
        designation: s.designation,
        hasLogin: !!s.userId,
        shift: shifts.find((x) => x.staffId === s.id)?.shift.name ?? null,
        status: s.attendance[0]?.status ?? null,
        checkIn: s.attendance[0]?.checkIn ?? null,
        checkOut: s.attendance[0]?.checkOut ?? null,
        note: s.attendance[0]?.note ?? null,
      })),
    });
  } catch (error) {
    console.error("Get attendance error:", error);
    return jsonError("Something went wrong", 500);
  }
}

const schema = z.discriminatedUnion("action", [
  // Manager — ek din ki hazri (ek ya sab staff)
  z.object({
    action: z.literal("mark"),
    date: z.string().refine(isValidDate, "Invalid date"),
    entries: z
      .array(z.object({ staffId: z.string().min(1), status: z.enum(STATUSES).nullable(), note: z.string().trim().max(120).optional() }))
      .min(1)
      .max(300),
  }),
  // Login staff — khud check-in / check-out (aaj ka)
  // qr = counter pe laga Staff QR (owner ne "sirf QR se" chalu kiya ho toh zaroori)
  z.object({ action: z.literal("checkin"), qr: z.string().max(100).optional() }),
  z.object({ action: z.literal("checkout"), qr: z.string().max(100).optional() }),
]);

export async function POST(request: Request) {
  try {
    const auth = await requireAuth("hr");
    if (auth.error) return auth.error;
    const { ctx } = auth;

    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError(parsed.error.issues[0]?.message || "Invalid request", 400);
    const b = parsed.data;

    if (b.action === "mark") {
      if (!HR_MANAGERS.includes(ctx.role)) return jsonError("Only the owner or manager can mark attendance", 403);
      if (b.date > todayKey()) return jsonError("You cannot mark attendance for a future date", 400);
      const ids = b.entries.map((e) => e.staffId);
      const valid = await db.staffMember.count({ where: { id: { in: ids }, restaurantId: ctx.restaurantId } });
      if (valid !== new Set(ids).size) return jsonError("Some staff were not found", 400);

      await db.$transaction(
        b.entries.map((e) =>
          e.status === null
            ? db.attendance.deleteMany({ where: { staffId: e.staffId, date: b.date } })
            : db.attendance.upsert({
                where: { staffId_date: { staffId: e.staffId, date: b.date } },
                update: { status: e.status, note: e.note ?? undefined, markedBy: ctx.userId },
                create: { staffId: e.staffId, date: b.date, status: e.status, note: e.note, markedBy: ctx.userId },
              })
        )
      );
      return NextResponse.json({ success: true });
    }

    // Self check-in/out — login staff (owner/manager bhi apni kar sakte hain agar profile ho)
    const me = await myStaffProfile(ctx.restaurantId, ctx.userId);
    if (!me) return jsonError("Your staff profile was not found. Ask the owner to add you.", 404);
    // Ghar se check-in na ho — owner ne "sirf Staff QR se" chalu kiya ho toh QR scan zaroori
    const gs = await gymSettings(ctx.restaurantId);
    if (gs.staffQrOnly && (!b.qr || b.qr !== gs.staffToken)) {
      return jsonError("Please scan the Staff QR at the gym to check in / out", 400);
    }
    const date = todayKey();
    const existing = await db.attendance.findUnique({ where: { staffId_date: { staffId: me.id, date } } });

    if (b.action === "checkin") {
      if (existing?.checkIn) return jsonError("You have already checked in today", 400);
      await db.attendance.upsert({
        where: { staffId_date: { staffId: me.id, date } },
        update: { checkIn: new Date(), status: "PRESENT", markedBy: ctx.userId },
        create: { staffId: me.id, date, status: "PRESENT", checkIn: new Date(), markedBy: ctx.userId },
      });
    } else {
      if (!existing?.checkIn) return jsonError("Please check in first", 400);
      if (existing.checkOut) return jsonError("You have already checked out today", 400);
      await db.attendance.update({ where: { id: existing.id }, data: { checkOut: new Date() } });
    }
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Attendance error:", error);
    return jsonError("Something went wrong", 500);
  }
}
