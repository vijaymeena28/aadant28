import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireAuth, jsonError } from "@/lib/api";
import { canManagePay, currentMonth, HR_MANAGERS, myStaffProfile, PAY_BLOCKED, salaryFor, syncLoginStaff } from "@/lib/hr";
import { todayKey } from "@/lib/time";

// name@okaxis jaisa
const UPI_RE = /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z]{2,64}$/;

// GET — Manager: saare staff + shifts. Baaki staff: apni hazri + salary
export async function GET() {
  try {
    const auth = await requireAuth("hr");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const today = todayKey();

    if (HR_MANAGERS.includes(ctx.role)) {
      await syncLoginStaff(ctx.restaurantId);
      const [staff, shifts] = await Promise.all([
        db.staffMember.findMany({
          where: { restaurantId: ctx.restaurantId },
          include: { attendance: { where: { date: today } } },
          orderBy: [{ isActive: "desc" }, { name: "asc" }],
        }),
        db.shift.findMany({ where: { restaurantId: ctx.restaurantId, isActive: true }, orderBy: { startTime: "asc" } }),
      ]);
      return NextResponse.json({
        success: true,
        data: {
          canManage: true,
          today,
          month: currentMonth(),
          staff: staff.map((s) => ({
            id: s.id,
            name: s.name,
            phone: s.phone,
            designation: s.designation,
            upiId: s.upiId,
            joiningDate: s.joiningDate,
            salaryType: s.salaryType,
            salaryAmount: Number(s.salaryAmount),
            hasLogin: !!s.userId,
            isActive: s.isActive,
            today: s.attendance[0] ? { status: s.attendance[0].status, checkIn: s.attendance[0].checkIn, checkOut: s.attendance[0].checkOut } : null,
          })),
          shifts: shifts.map((s) => ({ id: s.id, name: s.name, startTime: s.startTime, endTime: s.endTime })),
        },
      });
    }

    // Staff — sirf apna
    const me = await myStaffProfile(ctx.restaurantId, ctx.userId);
    if (!me) return NextResponse.json({ success: true, data: { canManage: false, me: null } });
    const month = currentMonth();
    const [todayRow, monthRows, salary, payments, shift] = await Promise.all([
      db.attendance.findUnique({ where: { staffId_date: { staffId: me.id, date: today } } }),
      db.attendance.findMany({ where: { staffId: me.id, date: { startsWith: month } }, orderBy: { date: "asc" } }),
      salaryFor(me, month),
      db.salaryPayment.findMany({ where: { staffId: me.id }, orderBy: { month: "desc" }, take: 12 }),
      db.shiftAssignment.findUnique({ where: { staffId_date: { staffId: me.id, date: today } }, include: { shift: true } }),
    ]);
    return NextResponse.json({
      success: true,
      data: {
        canManage: false,
        today,
        month,
        me: { id: me.id, name: me.name, designation: me.designation, salaryType: me.salaryType, salaryAmount: Number(me.salaryAmount) },
        todayAttendance: todayRow ? { status: todayRow.status, checkIn: todayRow.checkIn, checkOut: todayRow.checkOut } : null,
        todayShift: shift ? { name: shift.shift.name, startTime: shift.shift.startTime, endTime: shift.shift.endTime } : null,
        attendance: monthRows.map((a) => ({ date: a.date, status: a.status, checkIn: a.checkIn, checkOut: a.checkOut })),
        salary,
        payments: payments.map((p) => ({ id: p.id, month: p.month, net: Number(p.net), method: p.method, paidAt: p.paidAt })),
      },
    });
  } catch (error) {
    console.error("HR overview error:", error);
    return jsonError("Something went wrong", 500);
  }
}

const staffSchema = z.object({
  name: z.string().trim().min(2, "Please enter the name").max(80),
  phone: z.string().trim().max(15).optional(),
  designation: z.string().trim().min(2, "Please enter the job (e.g. Helper)").max(40),
  joiningDate: z.string().optional(),
  salaryType: z.enum(["MONTHLY", "DAILY"]),
  salaryAmount: z.number().min(0).max(10_000_000),
  // Salary isi UPI pe — khaali = nahi
  upiId: z.string().trim().max(100).refine((v) => v === "" || UPI_RE.test(v), "Please enter a valid UPI ID (e.g. name@okaxis)").optional(),
});

// POST — Naya staff (bina login wala: helper, cleaner...)
export async function POST(request: Request) {
  try {
    const auth = await requireAuth("hr");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    if (!HR_MANAGERS.includes(ctx.role)) return jsonError("Only the owner or manager can add staff", 403);

    const parsed = staffSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError(parsed.error.issues[0]?.message || "Invalid data", 400);
    const b = parsed.data;
    const s = await db.staffMember.create({
      data: {
        restaurantId: ctx.restaurantId,
        name: b.name,
        phone: b.phone || null,
        designation: b.designation,
        joiningDate: b.joiningDate ? new Date(b.joiningDate) : new Date(),
        salaryType: b.salaryType,
        salaryAmount: b.salaryAmount,
        upiId: b.upiId || null,
      },
    });
    return NextResponse.json({ success: true, data: { id: s.id } });
  } catch (error) {
    console.error("Create staff member error:", error);
    return jsonError("Something went wrong", 500);
  }
}

// PATCH — Profile / salary / active badlo
export async function PATCH(request: Request) {
  try {
    const auth = await requireAuth("hr");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    if (!HR_MANAGERS.includes(ctx.role)) return jsonError("Only the owner or manager can edit staff", 403);

    const parsed = staffSchema.partial().extend({ id: z.string().min(1), isActive: z.boolean().optional() }).safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError(parsed.error.issues[0]?.message || "Invalid data", 400);
    const { id, joiningDate, upiId, ...rest } = parsed.data;
    // Owner ke alawa koi apni ya doosre manager ki salary / profile nahi badalta
    const target = await db.staffMember.findFirst({ where: { id, restaurantId: ctx.restaurantId }, select: { userId: true } });
    if (target && !(await canManagePay(ctx, target.userId))) return jsonError(PAY_BLOCKED, 403);
    const res = await db.staffMember.updateMany({
      where: { id, restaurantId: ctx.restaurantId },
      data: { ...rest, ...(upiId !== undefined ? { upiId: upiId || null } : {}), ...(joiningDate ? { joiningDate: new Date(joiningDate) } : {}) },
    });
    if (res.count === 0) return jsonError("Staff member not found", 404);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Update staff member error:", error);
    return jsonError("Something went wrong", 500);
  }
}
