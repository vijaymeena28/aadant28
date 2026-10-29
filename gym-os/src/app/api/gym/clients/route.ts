import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { clientWhere, myStaffId, requireAuth, jsonError } from "@/lib/api";
import { dateKey, MEMBERSHIP_LITE, memberState, todayDate } from "@/lib/gym";
import { syncLoginStaff } from "@/lib/hr";

// Trainer ke "My clients" — jo member is trainer ko diye gaye (member ka trainer ya PT plan ka trainer)
export async function GET() {
  try {
    const auth = await requireAuth("clients");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    let staffId = await myStaffId(ctx);
    if (!staffId) {
      // Naya login — HR profile abhi bana nahi
      await syncLoginStaff(ctx.restaurantId);
      staffId = await myStaffId(ctx);
    }
    const restaurant = await db.restaurant.findUnique({ where: { id: ctx.restaurantId }, select: { name: true } });
    if (!staffId) return NextResponse.json({ success: true, data: { rows: [], gymName: restaurant?.name ?? "", trainerName: null, linked: false } });

    const today = todayDate();
    const [me, members] = await Promise.all([
      db.staffMember.findUnique({ where: { id: staffId }, select: { name: true } }),
      db.gymMember.findMany({
        where: { outletId: ctx.outletId, leftAt: null, ...clientWhere(staffId) },
        select: {
          id: true, memberNo: true, name: true, phone: true, photo: true, portalToken: true, lastVisitAt: true, trainerId: true, leftAt: true, medicalNotes: true,
          memberships: { where: { status: "ACTIVE" }, select: { ...MEMBERSHIP_LITE, trainerId: true } },
        },
        orderBy: { name: "asc" },
      }),
    ]);
    const ids = members.map((m) => m.id);
    const [charts, lastPt] = await Promise.all([
      db.gymChart.groupBy({ by: ["memberId"], where: { memberId: { in: ids } }, _count: true }),
      db.gymPtSession.groupBy({ by: ["memberId"], where: { memberId: { in: ids } }, _max: { createdAt: true } }),
    ]);

    const rows = members.map((m) => {
      const st = memberState(m, today);
      // Is trainer ka chal raha PT plan (sessions bache / khatam)
      const pt = m.memberships
        .filter((x) => x.trainerId === staffId && x.ptSessions > 0 && x.endDate >= today)
        .sort((a, b) => a.endDate.getTime() - b.endDate.getTime())[0];
      return {
        id: m.id,
        memberNo: m.memberNo,
        name: m.name,
        phone: m.phone,
        photo: m.photo,
        portalToken: m.portalToken,
        medicalNotes: m.medicalNotes,
        status: st.status,
        daysLeft: st.daysLeft,
        planName: st.current?.planName ?? null,
        lastVisitAt: m.lastVisitAt,
        pt: pt ? { membershipId: pt.id, used: pt.ptUsed, total: pt.ptSessions, endDate: dateKey(pt.endDate) } : null,
        charts: charts.find((c) => c.memberId === m.id)?._count ?? 0,
        lastPt: lastPt.find((c) => c.memberId === m.id)?._max.createdAt ?? null,
      };
    });
    // PT wale upar, phir naam se
    rows.sort((a, b) => (a.pt ? 0 : 1) - (b.pt ? 0 : 1) || a.name.localeCompare(b.name));
    return NextResponse.json({ success: true, data: { rows, gymName: restaurant?.name ?? "", trainerName: me?.name ?? null, linked: true } });
  } catch (error) {
    console.error("Gym clients GET error:", error);
    return jsonError("Something went wrong", 500);
  }
}
