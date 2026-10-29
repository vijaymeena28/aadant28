import { db } from "@/lib/db";
import { addDays, dateKey, gymSettings, memberState, publicUrl, todayDate } from "@/lib/gym";

// Renewal reminders — aaj kis member ko kaunsa reminder (plan khatam hone se 7/3/0 din pehle, 1/7/30 din baad).
// Owner ne din badle ho toh wahi. Ek din chhoot jaaye toh 3 din tak wahi reminder dikhta hai, phir agla.

const GRACE = 3;

// daysLeft (minus = khatam ho chuka) → aaj ka reminder offset, ya null
export function stageFor(daysLeft: number, before: number[], after: number[]) {
  if (daysLeft >= 0) {
    const o = before.filter((x) => x >= daysLeft).sort((a, b) => a - b)[0];
    return o !== undefined && o - daysLeft <= GRACE ? o : null;
  }
  const ago = -daysLeft;
  const a = after.filter((x) => x <= ago).sort((x, y) => y - x)[0];
  return a !== undefined && ago - a <= GRACE ? -a : null;
}

export interface DueReminder {
  memberId: string;
  membershipId: string;
  memberNo: number;
  name: string;
  phone: string;
  portalToken: string;
  planName: string;
  endDate: string;
  daysLeft: number;
  offset: number;
  link: string;
  whatsappSent: boolean;
  pushSent: boolean;
  hasPush: boolean;
}

export async function dueReminders(restaurantId: string, outletId: string, today = todayDate()) {
  const s = await gymSettings(restaurantId);
  const before = s.remindBefore.length ? s.remindBefore : [7, 3, 0];
  const after = s.remindAfter;
  const maxBefore = Math.max(0, ...before);
  const maxAfter = Math.max(0, ...after);
  // Sirf wahi jinka koi plan is khidki mein khatam hota hai
  const members = await db.gymMember.findMany({
    where: {
      outletId,
      leftAt: null,
      noReminders: false,
      memberships: { some: { status: "ACTIVE", endDate: { gte: addDays(today, -(maxAfter + GRACE)), lte: addDays(today, maxBefore) } } },
    },
    select: {
      id: true, memberNo: true, name: true, phone: true, portalToken: true, leftAt: true,
      memberships: { where: { status: "ACTIVE" }, select: { id: true, planName: true, category: true, startDate: true, endDate: true, frozenFrom: true, status: true, total: true, paid: true, ptSessions: true, ptUsed: true } },
    },
  });

  const rows: Omit<DueReminder, "whatsappSent" | "pushSent" | "hasPush">[] = [];
  for (const m of members) {
    const st = memberState(m, today);
    // Freeze / renew ho chuka (naya plan aage) — reminder nahi
    if ((st.status !== "ACTIVE" && st.status !== "EXPIRED") || st.daysLeft === null || !st.lastEnd) continue;
    const offset = stageFor(st.daysLeft, before, after);
    if (offset === null) continue;
    const ms = m.memberships.find((x) => x.endDate.getTime() === st.lastEnd!.getTime());
    if (!ms) continue;
    rows.push({
      memberId: m.id,
      membershipId: ms.id,
      memberNo: m.memberNo,
      name: m.name,
      phone: m.phone,
      portalToken: m.portalToken,
      planName: ms.planName,
      endDate: dateKey(ms.endDate) ?? "",
      daysLeft: st.daysLeft,
      offset,
      link: publicUrl(`/m/${m.portalToken}`),
    });
  }
  if (!rows.length) return { rows: [] as DueReminder[], settings: s };

  const [logs, subs] = await Promise.all([
    db.gymReminder.findMany({ where: { membershipId: { in: rows.map((r) => r.membershipId) } }, select: { membershipId: true, offset: true, channel: true } }),
    db.gymMemberPush.groupBy({ by: ["memberId"], where: { memberId: { in: rows.map((r) => r.memberId) } }, _count: true }),
  ]);
  const sent = new Set(logs.map((l) => `${l.membershipId}|${l.offset}|${l.channel}`));
  const withPush = new Set(subs.map((x) => x.memberId));
  const out: DueReminder[] = rows
    .map((r) => ({
      ...r,
      whatsappSent: sent.has(`${r.membershipId}|${r.offset}|WHATSAPP`),
      pushSent: sent.has(`${r.membershipId}|${r.offset}|PUSH`),
      hasPush: withPush.has(r.memberId),
    }))
    // Pehle jinka sabse jaldi khatam (aaj), phir aage wale, phir khatam ho chuke
    .sort((a, b) => (a.daysLeft >= 0 ? 0 : 1) - (b.daysLeft >= 0 ? 0 : 1) || Math.abs(a.daysLeft) - Math.abs(b.daysLeft));
  return { rows: out, settings: s };
}
