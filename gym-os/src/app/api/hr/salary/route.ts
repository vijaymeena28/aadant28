import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireAuth, jsonError } from "@/lib/api";
import { canManagePay, HR_MANAGERS, isValidMonth, PAY_BLOCKED, salaryFor } from "@/lib/hr";

// Mahine ki shuruaat/ant (IST) — performance count ke liye
function monthRange(month: string) {
  const start = new Date(`${month}-01T00:00:00+05:30`);
  const [y, m] = month.split("-").map(Number);
  const next = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
  return { start, end: new Date(`${next}-01T00:00:00+05:30`) };
}

// GET ?month=YYYY-MM — Manager: sabki salary. ?paymentId= — salary slip (manager ya wahi staff)
export async function GET(request: Request) {
  try {
    const auth = await requireAuth("hr");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const { searchParams } = new URL(request.url);

    const paymentId = searchParams.get("paymentId");
    if (paymentId) {
      const p = await db.salaryPayment.findFirst({ where: { id: paymentId, staff: { restaurantId: ctx.restaurantId } }, include: { staff: true } });
      if (!p) return jsonError("Salary slip not found", 404);
      if (!HR_MANAGERS.includes(ctx.role) && p.staff.userId !== ctx.userId) return jsonError("You can only see your own salary slip", 403);
      const restaurant = await db.restaurant.findUnique({ where: { id: ctx.restaurantId }, select: { name: true, address: true, city: true } });
      return NextResponse.json({
        success: true,
        data: {
          restaurant,
          staff: { name: p.staff.name, designation: p.staff.designation, phone: p.staff.phone, salaryType: p.staff.salaryType, salaryAmount: Number(p.staff.salaryAmount) },
          month: p.month,
          payableDays: Number(p.payableDays),
          earned: Number(p.earned),
          bonus: Number(p.bonus),
          advance: Number(p.advance),
          deduction: Number(p.deduction),
          net: Number(p.net),
          method: p.method,
          note: p.note,
          paidAt: p.paidAt,
        },
      });
    }

    if (!HR_MANAGERS.includes(ctx.role)) return jsonError("Only the owner or manager can see salaries", 403);
    const month = searchParams.get("month") || "";
    if (!isValidMonth(month)) return jsonError("Please choose a month", 400);

    const staff = await db.staffMember.findMany({ where: { restaurantId: ctx.restaurantId }, orderBy: [{ isActive: "desc" }, { name: "asc" }] });
    const { start, end } = monthRange(month);
    const userIds = staff.map((s) => s.userId).filter(Boolean) as string[];
    const handled = userIds.length
      ? await db.orderStatusHistory.groupBy({
          by: ["changedBy"],
          where: { changedBy: { in: userIds }, changedAt: { gte: start, lt: end } },
          _count: true,
        })
      : [];

    const rows = await Promise.all(
      staff.map(async (s) => ({
        staffId: s.id,
        name: s.name,
        designation: s.designation,
        upiId: s.upiId,
        isActive: s.isActive,
        salaryType: s.salaryType,
        salaryAmount: Number(s.salaryAmount),
        ordersHandled: s.userId ? handled.find((h) => h.changedBy === s.userId)?._count ?? 0 : null,
        ...(await salaryFor(s, month)),
      }))
    );
    // Us mahine ka koi record nahi aur staff inactive — list mein mat dikhao
    return NextResponse.json({ success: true, data: rows.filter((r) => r.isActive || r.markedDays > 0 || r.payment) });
  } catch (error) {
    console.error("Get salary error:", error);
    return jsonError("Something went wrong", 500);
  }
}

const schema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("adjust"),
    staffId: z.string().min(1),
    month: z.string().refine(isValidMonth),
    type: z.enum(["ADVANCE", "BONUS", "DEDUCTION"]),
    amount: z.number().positive("Amount must be more than 0").max(10_000_000),
    note: z.string().trim().max(120).optional(),
  }),
  z.object({ action: z.literal("removeAdjustment"), adjustmentId: z.string().min(1) }),
  z.object({
    action: z.literal("pay"),
    staffId: z.string().min(1),
    month: z.string().refine(isValidMonth),
    method: z.enum(["CASH", "UPI", "BANK"]),
    note: z.string().trim().max(120).optional(),
    utr: z.string().trim().max(40).optional(),
  }),
]);

export async function POST(request: Request) {
  try {
    const auth = await requireAuth("hr");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    if (!HR_MANAGERS.includes(ctx.role)) return jsonError("Only the owner or manager can manage salaries", 403);

    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError(parsed.error.issues[0]?.message || "Invalid request", 400);
    const b = parsed.data;

    if (b.action === "removeAdjustment") {
      const adj = await db.salaryAdjustment.findFirst({ where: { id: b.adjustmentId, staff: { restaurantId: ctx.restaurantId } } });
      if (!adj) return jsonError("Entry not found", 404);
      if (!(await canManagePay(ctx, (await db.staffMember.findUnique({ where: { id: adj.staffId }, select: { userId: true } }))?.userId ?? null))) return jsonError(PAY_BLOCKED, 403);
      const paid = await db.salaryPayment.count({ where: { staffId: adj.staffId, month: adj.month } });
      if (paid) return jsonError("Salary for this month is already paid", 400);
      await db.salaryAdjustment.delete({ where: { id: adj.id } });
      return NextResponse.json({ success: true });
    }

    const staff = await db.staffMember.findFirst({ where: { id: b.staffId, restaurantId: ctx.restaurantId } });
    if (!staff) return jsonError("Staff member not found", 404);
    // Owner ke alawa koi apni ya doosre manager ki salary mein bonus / advance / payment nahi daalta
    if (!(await canManagePay(ctx, staff.userId))) return jsonError(PAY_BLOCKED, 403);
    const paid = await db.salaryPayment.findUnique({ where: { staffId_month: { staffId: staff.id, month: b.month } } });
    if (paid) return jsonError("Salary for this month is already paid", 409);

    if (b.action === "adjust") {
      await db.salaryAdjustment.create({
        data: { staffId: staff.id, month: b.month, type: b.type, amount: b.amount, note: b.note || null, createdBy: ctx.userId },
      });
      return NextResponse.json({ success: true });
    }

    // pay — us waqt ka poora hisaab save (baad mein hazri badle toh bhi slip wahi rahe)
    const s = await salaryFor(staff, b.month);
    const payment = await db.salaryPayment.create({
      data: {
        staffId: staff.id,
        month: b.month,
        payableDays: s.payableDays,
        earned: s.earned,
        bonus: s.bonus,
        advance: s.advance,
        deduction: s.deduction,
        net: s.net,
        method: b.method,
        note: [b.utr && `UTR ${b.utr}`, b.note].filter(Boolean).join(" · ") || null,
        createdBy: ctx.userId,
      },
    });
    return NextResponse.json({ success: true, data: { paymentId: payment.id } });
  } catch (error) {
    console.error("Salary action error:", error);
    return jsonError("Something went wrong", 500);
  }
}

