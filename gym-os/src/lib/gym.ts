import { randomBytes, randomInt } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { todayKey } from "@/lib/time";

// Gym ka saajha hisaab — tareekh (IST din), member ka status, baaki paisa, number.
// @db.Date wale columns UTC midnight ki Date hain — "2026-10-29" → 2026-10-29T00:00:00Z.

const DAY = 86400000;

export function dayDate(key: string) {
  return new Date(`${key}T00:00:00.000Z`);
}

export function todayDate() {
  return dayDate(todayKey());
}

export function addDays(d: Date, n: number) {
  return new Date(d.getTime() + n * DAY);
}

// b - a, poore din
export function daysBetween(a: Date, b: Date) {
  return Math.round((b.getTime() - a.getTime()) / DAY);
}

export function dateKey(d: Date | null | undefined) {
  return d ? d.toISOString().slice(0, 10) : null;
}

export const num = (v: Prisma.Decimal | number | string | null | undefined) => Number(v ?? 0);

export type MemberStatus = "ACTIVE" | "EXPIRED" | "FROZEN" | "LEFT" | "NO_PLAN";

export interface MembershipLite {
  id: string;
  planName: string;
  category: string;
  startDate: Date;
  endDate: Date;
  frozenFrom: Date | null;
  total: Prisma.Decimal | number;
  paid: Prisma.Decimal | number;
  ptSessions: number;
  ptUsed: number;
  status: string;
}

export const MEMBERSHIP_LITE = {
  id: true, planName: true, category: true, startDate: true, endDate: true, frozenFrom: true,
  total: true, paid: true, ptSessions: true, ptUsed: true, status: true,
} satisfies Prisma.GymMembershipSelect;

// Member ka abhi ka haal — sabse aakhri chalne wala plan, kitne din bache, kitna baaki
export function memberState(m: { leftAt: Date | null; memberships: MembershipLite[] }, today = todayDate()) {
  const live = m.memberships.filter((x) => x.status === "ACTIVE");
  const dues = live.reduce((s, x) => s + Math.max(0, num(x.total) - num(x.paid)), 0);
  // Aaj chal raha plan; nahi toh aage shuru hone wala; nahi toh sabse aakhri khatam hua
  const sorted = [...live].sort((a, b) => b.endDate.getTime() - a.endDate.getTime());
  const current =
    sorted.find((x) => x.startDate <= today && x.endDate >= today) ??
    [...sorted].reverse().find((x) => x.startDate > today) ??
    sorted[0] ??
    null;
  const lastEnd = sorted[0]?.endDate ?? null;
  let status: MemberStatus;
  if (m.leftAt) status = "LEFT";
  else if (!current) status = "NO_PLAN";
  else if (current.frozenFrom) status = "FROZEN";
  else if (lastEnd && lastEnd >= today) status = "ACTIVE";
  else status = "EXPIRED";
  // ACTIVE: plan khatam hone mein kitne din; EXPIRED: kitne din pehle khatam (minus)
  const daysLeft = lastEnd ? daysBetween(today, lastEnd) : null;
  return { status, current, lastEnd, daysLeft, dues };
}

// Branch ka agla member number — advisory lock taaki do log ek saath add karein toh number na takraaye
export async function nextMemberNo(tx: Prisma.TransactionClient, outletId: string) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${"gym-member:" + outletId}))`;
  const last = await tx.gymMember.aggregate({ where: { outletId }, _max: { memberNo: true } });
  return (last._max.memberNo ?? 0) + 1;
}

export async function nextReceiptNo(tx: Prisma.TransactionClient, outletId: string) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${"gym-receipt:" + outletId}))`;
  const last = await tx.gymPayment.aggregate({ where: { outletId }, _max: { receiptNo: true } });
  return (last._max.receiptNo ?? 0) + 1;
}

export const newPin = () => String(randomInt(1000, 10000));
export const newToken = () => randomBytes(12).toString("base64url");

// Payment hua — membership ka "paid" dobara jodo (PAID wale hi)
export async function syncMembershipPaid(tx: Prisma.TransactionClient, membershipId: string) {
  const sum = await tx.gymPayment.aggregate({
    where: { membershipId, status: "PAID" },
    _sum: { amount: true },
  });
  await tx.gymMembership.update({ where: { id: membershipId }, data: { paid: sum._sum.amount ?? 0 } });
}

// Naya plan kab se shuru ho — chal raha plan ho toh uske khatam hone ke agle din se
export async function renewStart(memberId: string, today = todayDate()) {
  const last = await db.gymMembership.findFirst({
    where: { memberId, status: "ACTIVE" },
    orderBy: { endDate: "desc" },
    select: { endDate: true },
  });
  return last && last.endDate >= today ? addDays(last.endDate, 1) : today;
}

// Settings — pehli baar khule toh bana do (counter QR token ke saath)
export async function gymSettings(restaurantId: string) {
  const s = await db.gymSettings.findUnique({ where: { restaurantId } });
  if (s) return s;
  return db.gymSettings.upsert({
    where: { restaurantId },
    create: { restaurantId, counterToken: newToken() },
    update: {},
  });
}

export interface NewMembershipInput {
  planId?: string | null;
  // Plan na ho toh khud ka (custom)
  planName?: string;
  category?: string;
  durationDays?: number;
  price?: number;
  admissionFee?: number;
  ptSessions?: number;
  startDate?: string | null;
  discount?: number;
  trainerId?: string | null;
  note?: string | null;
  // Abhi kitna paisa liya (0 = baad mein)
  payAmount?: number;
  payMethod?: string;
  // UPI / bank ka reference number
  utr?: string | null;
}

// Plan do (join / renew) + saath mein jo paisa aaya uski receipt
export async function createMembership(
  tx: Prisma.TransactionClient,
  ctx: { restaurantId: string; outletId: string; userId: string },
  memberId: string,
  input: NewMembershipInput,
  start: Date
) {
  const plan = input.planId
    ? await tx.gymPlan.findFirst({ where: { id: input.planId, outletId: ctx.outletId } })
    : null;
  if (input.planId && !plan) throw new GymError("Plan not found");
  const durationDays = plan?.durationDays ?? input.durationDays ?? 30;
  const price = plan ? num(plan.price) : input.price ?? 0;
  const admissionFee = input.admissionFee ?? (plan ? num(plan.admissionFee) : 0);
  const discount = Math.min(input.discount ?? 0, price + admissionFee);
  const total = Math.max(0, price + admissionFee - discount);
  const startDate = input.startDate ? dayDate(input.startDate) : start;
  const membership = await tx.gymMembership.create({
    data: {
      restaurantId: ctx.restaurantId,
      outletId: ctx.outletId,
      memberId,
      planId: plan?.id ?? null,
      planName: plan?.name ?? input.planName ?? "Custom plan",
      category: plan?.category ?? input.category ?? "Gym",
      startDate,
      endDate: addDays(startDate, durationDays - 1),
      price,
      admissionFee,
      discount,
      total,
      ptSessions: plan?.ptSessions ?? input.ptSessions ?? 0,
      maxFreezeDays: plan?.maxFreezeDays ?? 0,
      trainerId: input.trainerId || null,
      note: input.note || null,
      createdById: ctx.userId,
    },
  });
  let payment = null;
  const pay = Math.min(input.payAmount ?? 0, total);
  if (pay > 0) {
    payment = await tx.gymPayment.create({
      data: {
        restaurantId: ctx.restaurantId,
        outletId: ctx.outletId,
        memberId,
        membershipId: membership.id,
        amount: pay,
        method: input.payMethod || "CASH",
        utr: input.utr || null,
        receiptNo: await nextReceiptNo(tx, ctx.outletId),
        createdById: ctx.userId,
      },
    });
    await tx.gymMembership.update({ where: { id: membership.id }, data: { paid: pay } });
  }
  return { membership, payment };
}

// User ko dikhne wali galti (400) — baaki sab 500
export class GymError extends Error {}

export function cleanPhone(p: string) {
  const d = p.replace(/\D/g, "");
  // Aage +91 / 0 laga ho toh hatao; koi aur lamba number galat hi rehne do
  return /^(91|0|091)\d{10}$/.test(d) ? d.slice(-10) : d;
}

export { inr, fmtDate } from "@/lib/gym-shared";

// Public link — aadant28.in/gym/... (dev pe localhost)
export function publicUrl(path: string) {
  const base = (process.env.NEXT_PUBLIC_APP_URL || "https://www.aadant28.in").replace(/\/$/, "");
  return `${base}/gym${path}`;
}