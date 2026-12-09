import { db } from "@/lib/db";
import { ROLE_LABEL, type Role } from "@/lib/permissions";
import { todayKey } from "@/lib/time";

// Staff HR — hazri aur salary ka hisaab

export const HR_MANAGERS = ["OWNER", "MANAGER"];

// Tankhwah wale din: Present 1, Week-off 1, Half-day ½. Leave/Absent = 0
export const PAY_WEIGHT: Record<string, number> = { PRESENT: 1, WEEK_OFF: 1, HALF_DAY: 0.5, LEAVE: 0, ABSENT: 0 };

const r2 = (n: number) => Math.round(n * 100) / 100;

export function currentMonth() {
  return todayKey().slice(0, 7); // "2026-09"
}

export function daysInMonth(month: string) {
  const [y, m] = month.split("-").map(Number);
  return new Date(y, m, 0).getDate();
}

export function monthDates(month: string) {
  return Array.from({ length: daysInMonth(month) }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`);
}

export function isValidMonth(m: string) {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(m);
}

export function isValidDate(d: string) {
  return /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(d);
}

// Login wale staff (owner chhod ke) ka HR profile nahi hai toh bana do
export async function syncLoginStaff(restaurantId: string) {
  const [members, profiles] = await Promise.all([
    db.restaurantUser.findMany({
      where: { restaurantId, role: { not: "OWNER" } },
      include: { user: { select: { name: true, phone: true } } },
    }),
    db.staffMember.findMany({ where: { restaurantId, userId: { not: null } }, select: { userId: true } }),
  ]);
  const have = new Set(profiles.map((p) => p.userId));
  const missing = members.filter((m) => !have.has(m.userId));
  if (missing.length === 0) return;
  await db.staffMember.createMany({
    data: missing.map((m) => ({
      restaurantId,
      userId: m.userId,
      name: m.user.name,
      phone: m.user.phone,
      // Gym ke naam — Trainer / Reception / Helper / Manager
      designation: ROLE_LABEL[m.role as Role] ?? m.role.charAt(0) + m.role.slice(1).toLowerCase(),
      isActive: m.isActive,
    })),
    skipDuplicates: true,
  });
}

type StaffForPay = { id: string; salaryType: string; salaryAmount: unknown };

// Ek staff ki ek mahine ki salary
export async function salaryFor(staff: StaffForPay, month: string) {
  const [att, adj, paid] = await Promise.all([
    db.attendance.findMany({ where: { staffId: staff.id, date: { startsWith: month } } }),
    db.salaryAdjustment.findMany({ where: { staffId: staff.id, month }, orderBy: { createdAt: "asc" } }),
    db.salaryPayment.findUnique({ where: { staffId_month: { staffId: staff.id, month } } }),
  ]);

  const counts = { PRESENT: 0, HALF_DAY: 0, ABSENT: 0, LEAVE: 0, WEEK_OFF: 0 } as Record<string, number>;
  for (const a of att) counts[a.status] = (counts[a.status] || 0) + 1;
  const payableDays = att.reduce((s, a) => s + (PAY_WEIGHT[a.status] ?? 0), 0);

  const amount = Number(staff.salaryAmount);
  const earned = staff.salaryType === "DAILY" ? amount * payableDays : (amount / daysInMonth(month)) * payableDays;
  const sum = (t: string) => adj.filter((a) => a.type === t).reduce((s, a) => s + Number(a.amount), 0);
  const bonus = sum("BONUS");
  const advance = sum("ADVANCE");
  const deduction = sum("DEDUCTION");

  return {
    month,
    counts,
    markedDays: att.length,
    payableDays,
    earned: r2(earned),
    bonus: r2(bonus),
    advance: r2(advance),
    deduction: r2(deduction),
    net: r2(Math.max(earned + bonus - advance - deduction, 0)),
    adjustments: adj.map((a) => ({ id: a.id, type: a.type, amount: Number(a.amount), note: a.note, createdAt: a.createdAt })),
    payment: paid
      ? { id: paid.id, net: Number(paid.net), method: paid.method, paidAt: paid.paidAt, note: paid.note }
      : null,
  };
}

// Login staff ke liye apna HR profile
export async function myStaffProfile(restaurantId: string, userId: string) {
  await syncLoginStaff(restaurantId);
  return db.staffMember.findUnique({ where: { restaurantId_userId: { restaurantId, userId } } });
}

// Salary / HR profile kaun badal sakta hai: owner sabka. Manager baaki staff ka — par apna khud ka nahi,
// na hi doosre manager ka (warna manager apni salary badha ke bonus jod ke khud ko "paid" kar deta).
export const PAY_BLOCKED = "Only the owner can change your own salary or another manager's salary";
export async function canManagePay(ctx: { role: string; restaurantId: string; userId: string }, staffUserId: string | null) {
  if (ctx.role === "OWNER" || !staffUserId) return true;
  if (staffUserId === ctx.userId) return false;
  const m = await db.restaurantUser.findUnique({
    where: { userId_restaurantId: { userId: staffUserId, restaurantId: ctx.restaurantId } },
    select: { role: true },
  });
  return !m || (m.role !== "OWNER" && m.role !== "MANAGER");
}
