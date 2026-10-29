import { db } from "@/lib/db";
import { addDays, dateKey, daysBetween, gymSettings, MEMBERSHIP_LITE, memberState, num, todayDate } from "@/lib/gym";
import { todayKey } from "@/lib/time";

// Dashboard ka saara hisaab ek jagah — home page aur raat ki report (push) dono yahi padhte hain
export async function gymOverview(restaurantId: string, outletId: string) {
  const today = todayDate();
  const IST = 5.5 * 3600000;
  const dayStart = new Date(today.getTime() - IST);
  const monthStart = new Date(new Date(`${todayKey().slice(0, 7)}-01T00:00:00Z`).getTime() - IST);
  const settings = await gymSettings(restaurantId);
  const endOfToday = new Date(dayStart.getTime() + 86400000 - 1);

  const [members, todayVisits, visits45, todayPay, monthPay, followUps, pendingPayments, newReviews, planCount, newToday] = await Promise.all([
    db.gymMember.findMany({
      where: { outletId, leftAt: null },
      select: {
        id: true, memberNo: true, name: true, phone: true, dob: true, anniversary: true, leftAt: true, lastVisitAt: true, portalToken: true,
        memberships: { where: { status: "ACTIVE" }, select: MEMBERSHIP_LITE },
      },
    }),
    db.gymAttendance.count({ where: { outletId, date: today } }),
    db.gymAttendance.groupBy({ by: ["memberId"], where: { outletId, date: { gte: addDays(today, -45) } }, _count: true }),
    db.gymPayment.aggregate({ where: { outletId, status: "PAID", createdAt: { gte: dayStart } }, _sum: { amount: true }, _count: true }),
    db.gymPayment.aggregate({ where: { outletId, status: "PAID", createdAt: { gte: monthStart } }, _sum: { amount: true } }),
    db.gymInquiry.findMany({
      where: { outletId, status: { in: ["HOT", "WARM", "COLD"] }, followUpAt: { lte: endOfToday } },
      orderBy: { followUpAt: "asc" },
      take: 8,
      select: { id: true, name: true, phone: true, status: true, followUpAt: true, interest: true },
    }),
    db.gymPayment.count({ where: { outletId, status: "PENDING" } }),
    db.gymReview.count({ where: { outletId, status: "NEW" } }),
    db.gymPlan.count({ where: { outletId } }),
    db.gymMember.count({ where: { outletId, createdAt: { gte: dayStart } } }),
  ]);

  const visitCount = new Map(visits45.map((v) => [v.memberId, v._count]));
  const mmdd = todayKey().slice(5);
  const rows = members.map((m) => {
    const st = memberState(m, today);
    const sinceVisit = m.lastVisitAt ? daysBetween(m.lastVisitAt, new Date()) : null;
    return {
      id: m.id, memberNo: m.memberNo, name: m.name, phone: m.phone, portalToken: m.portalToken,
      status: st.status, daysLeft: st.daysLeft, dues: st.dues, planName: st.current?.planName ?? null,
      sinceVisit,
      risk: st.status === "ACTIVE" && (visitCount.get(m.id) ?? 0) >= 4 && sinceVisit !== null && sinceVisit >= settings.riskDays,
      birthday: dateKey(m.dob)?.slice(5) === mmdd,
      anniversary: dateKey(m.anniversary)?.slice(5) === mmdd,
    };
  });

  const active = rows.filter((r) => r.status === "ACTIVE");
  const expiring = active.filter((r) => r.daysLeft !== null && r.daysLeft <= settings.reminderDays).sort((a, b) => a.daysLeft! - b.daysLeft!);
  // Pichhle 30 din mein khatam hue — renew nahi karaya
  const expired = rows.filter((r) => r.status === "EXPIRED" && r.daysLeft !== null && r.daysLeft >= -30).sort((a, b) => b.daysLeft! - a.daysLeft!);
  const dues = rows.filter((r) => r.dues > 0).sort((a, b) => b.dues - a.dues);
  const risk = rows.filter((r) => r.risk).sort((a, b) => (b.sinceVisit ?? 0) - (a.sinceVisit ?? 0));
  const celebrations = rows.filter((r) => r.birthday || r.anniversary);

  return {
    settings,
    counts: {
      members: rows.length,
      active: active.length,
      frozen: rows.filter((r) => r.status === "FROZEN").length,
      todayVisits,
      newToday,
      todayCollection: num(todayPay._sum.amount),
      todayPayments: todayPay._count,
      monthCollection: num(monthPay._sum.amount),
      duesTotal: dues.reduce((s, r) => s + r.dues, 0),
      pendingPayments,
      newReviews,
      planCount,
    },
    expiring,
    expired,
    dues,
    risk,
    celebrations,
    followUps,
  };
}
