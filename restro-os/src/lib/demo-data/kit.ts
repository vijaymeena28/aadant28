import { randomBytes } from "crypto";
import type { BusinessType, Prisma } from "@prisma/client";

// Demo data banane ke saajha auzaar — tareekh hamesha "aaj" ke aas-paas, naam nakli.

export type Tx = Prisma.TransactionClient;
export const DAY = 86_400_000;
const IST = 5.5 * 3_600_000;

export const r2 = (n: number) => Math.round(n * 100) / 100;
export const token = (n = 12) => randomBytes(n).toString("base64url");

const FIRST = ["Rahul", "Priya", "Amit", "Neha", "Vikas", "Pooja", "Rohit", "Anjali", "Suresh", "Kavita", "Arjun", "Sneha", "Manish", "Ritu", "Deepak", "Imran", "Sanjay", "Nisha", "Karan", "Divya", "Ajay", "Swati", "Harpreet", "Komal", "Joseph", "Shalini", "Nitin", "Payal", "Gaurav", "Simran"];
const LAST = ["Sharma", "Verma", "Gupta", "Meena", "Singh", "Agarwal", "Jain", "Patel", "Yadav", "Khan", "Mehta", "Rathore", "Saini", "Joshi", "Kumar", "Bansal", "Mishra", "Nair"];

export interface Kit {
  tx: Tx;
  R: string; // business
  O: string; // branch
  U: string; // demo owner ka login
  todayKey: string;
  // Aaj abhi kitne minute hue (IST)
  nowMin: number;
  key: (offset: number) => string;
  // @db.Date ke liye — us din ki UTC aadhi raat
  date: (offset: number) => Date;
  // Us din (IST) itne minute baad — asli samay
  at: (offset: number, minutes: number) => Date;
  weekday: (offset: number) => number;
  rnd: () => number;
  int: (lo: number, hi: number) => number;
  pick: <T>(a: readonly T[]) => T;
  chance: (p: number) => boolean;
  person: () => string;
  phone: () => string;
}

export function makeKit(tx: Tx, ids: { R: string; O: string; U: string }): Kit {
  let seed = 2828;
  const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const int = (lo: number, hi: number) => lo + Math.floor(rnd() * (hi - lo + 1));
  const pick = <T,>(a: readonly T[]) => a[Math.floor(rnd() * a.length)];
  const now = Date.now();
  const todayKey = new Date(now + IST).toISOString().slice(0, 10);
  const today = new Date(`${todayKey}T00:00:00Z`).getTime();
  let people = 0;
  return {
    tx,
    ...ids,
    todayKey,
    nowMin: Math.floor((now + IST - today) / 60_000),
    key: (o) => new Date(today + o * DAY).toISOString().slice(0, 10),
    date: (o) => new Date(today + o * DAY),
    at: (o, m) => new Date(today + o * DAY + m * 60_000 - IST),
    weekday: (o) => new Date(today + o * DAY).getUTCDay(),
    rnd,
    int,
    pick,
    chance: (p) => rnd() < p,
    person: () => `${pick(FIRST)} ${pick(LAST)}`,
    // Ek jaise dikhne wale nakli number (90000 01001, 01002...) — demo mein WhatsApp / call waise bhi band hai
    phone: () => `90000${String(1001 + people++).padStart(5, "0")}`,
  };
}

export async function chunks<T>(rows: T[], size: number, save: (part: T[]) => Promise<unknown>) {
  for (let i = 0; i < rows.length; i += size) await save(rows.slice(i, i + size));
}

export async function setCounters(tx: Tx, values: Map<string, number>) {
  if (values.size) await tx.counter.createMany({ data: [...values].map(([key, value]) => ({ key, value })), skipDuplicates: true });
}

// Staff (HR): profile, shift, pichhle 14 din ki hazri, ek advance. Login nahi banta (demo mein staff login band hai).
export async function seedStaff(k: Kit, staff: [name: string, designation: string, salary: number][]) {
  const { tx, R, U } = k;
  const { randomUUID } = await import("crypto");
  const rows = staff.map(([name, designation, salaryAmount]) => ({ id: randomUUID(), restaurantId: R, name, designation, salaryAmount, phone: k.phone(), joiningDate: k.at(-k.int(90, 500), 600) }));
  await tx.staffMember.createMany({ data: rows });
  const morning = randomUUID();
  const evening = randomUUID();
  await tx.shift.createMany({
    data: [
      { id: morning, restaurantId: R, name: "Morning", startTime: "08:00", endTime: "16:00" },
      { id: evening, restaurantId: R, name: "Evening", startTime: "15:00", endTime: "23:00" },
    ],
  });
  const attendance: Prisma.AttendanceCreateManyInput[] = [];
  const shifts: Prisma.ShiftAssignmentCreateManyInput[] = [];
  rows.forEach((s, i) => {
    const late = i % 2 === 1;
    for (let d = -14; d <= 0; d++) {
      shifts.push({ staffId: s.id, shiftId: late ? evening : morning, date: k.key(d) });
      const start = (late ? 15 : 8) * 60 + k.int(-8, 20);
      if (d === 0 && start > k.nowMin) continue;
      const off = k.weekday(d) === (i % 6) + 1;
      const status = off ? "WEEK_OFF" : k.chance(0.06) ? "ABSENT" : "PRESENT";
      attendance.push({
        staffId: s.id,
        date: k.key(d),
        status,
        checkIn: status === "PRESENT" ? k.at(d, start) : null,
        checkOut: status === "PRESENT" && d < 0 ? k.at(d, start + 8 * 60) : null,
        markedBy: U,
      });
    }
  });
  await tx.shiftAssignment.createMany({ data: shifts });
  await tx.attendance.createMany({ data: attendance });
  await tx.salaryAdjustment.create({ data: { staffId: rows[0].id, month: k.todayKey.slice(0, 7), type: "ADVANCE", amount: 2000, note: "Advance", createdBy: U } });
  return rows;
}

// Business ki shuruaati jaankari — Refresh pe yahi wapas aati hai
export const DEMO_BUSINESS: Record<BusinessType, { name: string; branch: string; slug: string; description: string; more?: Partial<Prisma.RestaurantUncheckedCreateInput> }> = {
  RESTAURANT: { name: "Demo Restaurant", branch: "Main Branch", slug: "aadant28-demo-restaurant", description: "Sample restaurant for the AADANT28 team", more: { taxPercent: 5 } },
  HOTEL: { name: "Demo Hotel", branch: "Main Property", slug: "aadant28-demo-hotel", description: "Sample hotel for the AADANT28 team", more: { roomGstEnabled: true } },
  BILLIARD: { name: "Demo Snooker Club", branch: "Main Branch", slug: "aadant28-demo-billiard", description: "Sample club for the AADANT28 team" },
  GYM: { name: "Demo Gym", branch: "Main Branch", slug: "aadant28-demo-gym", description: "Sample gym for the AADANT28 team" },
};
