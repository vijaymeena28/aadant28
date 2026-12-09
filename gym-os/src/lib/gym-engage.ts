import { db } from "@/lib/db";
import { addDays, num, todayDate } from "@/lib/gym";
import { todayKey } from "@/lib/time";

// Leaderboard + challenge ki ginti — dashboard aur member portal dono yahi use karte hain

// Is mahine sabse zyada aane wale
export async function attendanceLeaders(outletId: string, limit = 10) {
  const from = new Date(`${todayKey().slice(0, 7)}-01T00:00:00Z`);
  const g = await db.gymAttendance.groupBy({
    by: ["memberId"],
    where: { outletId, date: { gte: from } },
    _count: true,
    orderBy: { _count: { memberId: "desc" } },
    take: limit,
  });
  const members = await db.gymMember.findMany({ where: { id: { in: g.map((x) => x.memberId) } }, select: { id: true, name: true, memberNo: true } });
  const byId = new Map(members.map((m) => [m.id, m]));
  return g.map((x) => ({ memberId: x.memberId, name: byId.get(x.memberId)?.name ?? "-", memberNo: byId.get(x.memberId)?.memberNo ?? 0, value: x._count }));
}

// Pehla vs aakhri weight (tareekh ke beech) — sabse zyada ghataane wale
export async function weightLossLeaders(restaurantId: string, outletId: string, from: Date, to: Date, limit = 10) {
  const rows = await db.gymProgress.findMany({
    where: { restaurantId, date: { gte: addDays(from, -15), lte: to }, weight: { not: null }, member: { outletId } },
    orderBy: { date: "asc" },
    select: { memberId: true, weight: true, member: { select: { name: true, memberNo: true } } },
  });
  const first = new Map<string, number>();
  const last = new Map<string, { w: number; name: string; no: number }>();
  for (const r of rows) {
    if (!first.has(r.memberId)) first.set(r.memberId, num(r.weight));
    last.set(r.memberId, { w: num(r.weight), name: r.member.name, no: r.member.memberNo });
  }
  return [...last.entries()]
    .map(([memberId, l]) => ({ memberId, name: l.name, memberNo: l.no, value: Math.round((first.get(memberId)! - l.w) * 10) / 10 }))
    .filter((x) => x.value > 0)
    .sort((a, b) => b.value - a.value)
    .slice(0, limit);
}

// Sabse zyada naye member laane wale
export async function referralLeaders(outletId: string, limit = 10) {
  const g = await db.gymMember.groupBy({
    by: ["referredById"],
    where: { outletId, referredById: { not: null } },
    _count: true,
    orderBy: { _count: { referredById: "desc" } },
    take: limit,
  });
  const ids = g.map((x) => x.referredById!).filter(Boolean);
  const members = await db.gymMember.findMany({ where: { id: { in: ids }, outletId }, select: { id: true, name: true, memberNo: true } });
  const byId = new Map(members.map((m) => [m.id, m]));
  return g.map((x) => ({ memberId: x.referredById!, name: byId.get(x.referredById!)?.name ?? "-", memberNo: byId.get(x.referredById!)?.memberNo ?? 0, value: x._count }));
}

// Challenge ki standings — ATTENDANCE: kitni baar aaye; WEIGHT_LOSS: kitna kg ghata
export async function challengeStandings(c: { restaurantId: string; outletId: string; kind: string; startDate: Date; endDate: Date }, limit = 20) {
  if (c.kind === "WEIGHT_LOSS") return weightLossLeaders(c.restaurantId, c.outletId, c.startDate, c.endDate, limit);
  const g = await db.gymAttendance.groupBy({
    by: ["memberId"],
    where: { outletId: c.outletId, date: { gte: c.startDate, lte: c.endDate } },
    _count: true,
    orderBy: { _count: { memberId: "desc" } },
    take: limit,
  });
  const members = await db.gymMember.findMany({ where: { id: { in: g.map((x) => x.memberId) } }, select: { id: true, name: true, memberNo: true } });
  const byId = new Map(members.map((m) => [m.id, m]));
  return g.map((x) => ({ memberId: x.memberId, name: byId.get(x.memberId)?.name ?? "-", memberNo: byId.get(x.memberId)?.memberNo ?? 0, value: x._count }));
}

export async function activeChallenges(outletId: string) {
  return db.gymChallenge.findMany({ where: { outletId, endDate: { gte: todayDate() } }, orderBy: { endDate: "asc" } });
}

