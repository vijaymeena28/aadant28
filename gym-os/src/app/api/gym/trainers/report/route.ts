import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireAuth, jsonError } from "@/lib/api";
import { todayDate } from "@/lib/gym";
import { currentMonth, syncLoginStaff } from "@/lib/hr";

// Owner / manager (Trainers & PT page) — har trainer ke clients, PT clients, is mahine ke PT session, bache session, hazri.
// POST = members ko kisi trainer ko do / ek trainer se doosre pe (PT plan ka trainer bhi)

export async function GET() {
  try {
    const auth = await requireAuth("staff");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    await syncLoginStaff(ctx.restaurantId);
    const month = currentMonth();
    const [y, m] = month.split("-").map(Number);
    // IST mahina → UTC
    const from = new Date(Date.UTC(y, m - 1, 1) - 5.5 * 3600000);
    const to = new Date(Date.UTC(y, m, 1) - 5.5 * 3600000);
    const today = todayDate();

    const [staff, members, sessions, attendance] = await Promise.all([
      db.staffMember.findMany({ where: { restaurantId: ctx.restaurantId, isActive: true }, select: { id: true, name: true, designation: true, phone: true, userId: true }, orderBy: { name: "asc" } }),
      db.gymMember.findMany({
        where: { outletId: ctx.outletId, leftAt: null },
        select: {
          id: true, name: true, memberNo: true, trainerId: true,
          memberships: { where: { status: "ACTIVE", endDate: { gte: today } }, select: { id: true, trainerId: true, ptSessions: true, ptUsed: true, planName: true } },
        },
      }),
      db.gymPtSession.groupBy({ by: ["byStaffId"], where: { outletId: ctx.outletId, createdAt: { gte: from, lt: to } }, _count: true }),
      db.attendance.groupBy({ by: ["staffId"], where: { date: { startsWith: month }, status: { in: ["PRESENT", "HALF_DAY"] }, staff: { restaurantId: ctx.restaurantId } }, _count: true }),
    ]);

    const trainers = staff.map((s) => {
      const clients = members
        .filter((mm) => mm.trainerId === s.id || mm.memberships.some((x) => x.trainerId === s.id))
        .map((mm) => {
          const pt = mm.memberships.find((x) => x.trainerId === s.id && x.ptSessions > 0);
          return { id: mm.id, name: mm.name, memberNo: mm.memberNo, pt: pt ? { used: pt.ptUsed, total: pt.ptSessions, plan: pt.planName } : null };
        })
        .sort((a, b) => (a.pt ? 0 : 1) - (b.pt ? 0 : 1) || a.name.localeCompare(b.name));
      const pts = clients.filter((c) => c.pt);
      return {
        ...s,
        clients,
        ptClients: pts.length,
        sessionsLeft: pts.reduce((t, c) => t + Math.max(0, c.pt!.total - c.pt!.used), 0),
        sessionsThisMonth: sessions.find((x) => x.byStaffId === s.id)?._count ?? 0,
        daysPresent: attendance.find((x) => x.staffId === s.id)?._count ?? 0,
      };
    });
    // Jinke clients hain ya trainer naam ke — upar
    trainers.sort((a, b) => b.clients.length - a.clients.length || a.name.localeCompare(b.name));
    const unassigned = members.filter((mm) => !mm.trainerId && !mm.memberships.some((x) => x.trainerId)).length;
    return NextResponse.json({ success: true, data: { month, trainers, unassigned } });
  } catch (error) {
    console.error("Gym trainers GET error:", error);
    return jsonError("Something went wrong", 500);
  }
}

const postSchema = z.object({
  memberIds: z.array(z.string()).min(1).max(500),
  // null = trainer hatao
  trainerId: z.string().nullable(),
});

export async function POST(request: Request) {
  try {
    const auth = await requireAuth("staff");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const parsed = postSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError("Please choose members", 400);
    const { memberIds, trainerId } = parsed.data;
    if (trainerId && !(await db.staffMember.findFirst({ where: { id: trainerId, restaurantId: ctx.restaurantId, isActive: true }, select: { id: true } }))) {
      return jsonError("Trainer not found", 404);
    }
    const today = todayDate();
    const [members] = await db.$transaction([
      db.gymMember.updateMany({ where: { id: { in: memberIds }, outletId: ctx.outletId }, data: { trainerId } }),
      // Chal raha PT plan bhi naye trainer ka (bache session wahi dega)
      db.gymMembership.updateMany({
        where: { memberId: { in: memberIds }, outletId: ctx.outletId, status: "ACTIVE", ptSessions: { gt: 0 }, endDate: { gte: today } },
        data: { trainerId },
      }),
    ]);
    return NextResponse.json({ success: true, data: { count: members.count } });
  } catch (error) {
    console.error("Gym trainers POST error:", error);
    return jsonError("Something went wrong", 500);
  }
}
