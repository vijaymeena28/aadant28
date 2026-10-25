import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { addDays, dateKey, money, nightsBetween } from "@/lib/hotel";

// Rate calendar — har raat ka rate: khaas din (tyohar) > weekend rate > normal rate.
// Weekend = hotel ki weekendDays (default Shukra + Shani ki raat).
// Smart pricing: normal / weekend rate pe occupancy ka rule ("80%+ bhara → +15%"). Khaas din ka rate owner ka — us pe rule nahi.

type Tx = Prisma.TransactionClient | typeof db;
export type NightRate = {
  date: string;
  rate: number;
  kind: "base" | "weekend" | "special" | "dynamic";
  label?: string | null;
  // Smart pricing — rule se pehle ka rate aur us raat kitna bhara
  before?: number;
  occupancy?: number;
};

const ACTIVE = ["RESERVED", "CHECKED_IN"] as const;

// Is room type ki har raat kitne % room bhare (bookings + OTA/iCal block). Maintenance wale room ginti se bahar.
export async function occupancyByNight(tx: Tx, roomTypeId: string, checkIn: Date, checkOut: Date, excludeBookingId?: string) {
  const rooms = await tx.room.findMany({ where: { roomTypeId, isActive: true, status: { not: "MAINTENANCE" } }, select: { id: true } });
  const ids = rooms.map((r) => r.id);
  const out = new Map<string, number>();
  if (!ids.length) return out;
  const [bookings, blocks] = await Promise.all([
    tx.booking.findMany({
      where: { roomId: { in: ids }, status: { in: [...ACTIVE] }, checkIn: { lt: checkOut }, checkOut: { gt: checkIn }, ...(excludeBookingId ? { id: { not: excludeBookingId } } : {}) },
      select: { roomId: true, checkIn: true, checkOut: true },
    }),
    tx.externalBlock.findMany({ where: { roomId: { in: ids }, start: { lt: checkOut }, end: { gt: checkIn } }, select: { roomId: true, start: true, end: true } }),
  ]);
  const spans = [...bookings.map((b) => ({ roomId: b.roomId, from: b.checkIn, to: b.checkOut })), ...blocks.map((b) => ({ roomId: b.roomId, from: b.start, to: b.end }))];
  const nights = nightsBetween(checkIn, checkOut);
  for (let i = 0; i < nights; i++) {
    const d = addDays(checkIn, i);
    const busy = new Set(spans.filter((x) => x.from <= d && x.to > d).map((x) => x.roomId));
    out.set(dateKey(d), Math.round((busy.size / ids.length) * 100));
  }
  return out;
}

type Rule = { condition: string; occupancy: number; percent: number };

// Kai rule lagein toh sabse tagda: bhare hue (ABOVE) mein sabse bada +, khaali (BELOW) mein sabse bada −
export function pickRule(rules: Rule[], occupancy: number): Rule | null {
  const above = rules.filter((r) => r.condition === "ABOVE" && occupancy >= r.occupancy);
  if (above.length) return above.reduce((a, b) => (b.percent > a.percent ? b : a));
  const below = rules.filter((r) => r.condition === "BELOW" && occupancy < r.occupancy);
  if (below.length) return below.reduce((a, b) => (b.percent < a.percent ? b : a));
  return null;
}

// ₹10 mein round, kam se kam ₹10
export const adjustRate = (rate: number, percent: number) => Math.max(10, Math.round((rate * (1 + percent / 100)) / 10) * 10);

export async function nightlyRates(
  tx: Tx,
  roomTypeId: string,
  checkIn: Date,
  checkOut: Date,
  // Booking badal rahe hain — woh khud apni occupancy mein na gine
  opts: { excludeBookingId?: string } = {}
): Promise<NightRate[]> {
  const type = await tx.roomType.findUnique({
    where: { id: roomTypeId },
    select: { baseRate: true, weekendRate: true, restaurantId: true, outletId: true },
  });
  if (!type) return [];
  const [hotel, specials, rules] = await Promise.all([
    tx.restaurant.findUnique({ where: { id: type.restaurantId }, select: { weekendDays: true } }),
    tx.rateOverride.findMany({ where: { roomTypeId, date: { gte: checkIn, lt: checkOut } }, select: { date: true, rate: true, label: true } }),
    tx.pricingRule.findMany({
      where: { outletId: type.outletId, isActive: true, OR: [{ roomTypeId: null }, { roomTypeId }] },
      select: { condition: true, occupancy: true, percent: true },
    }),
  ]);
  // Rule na ho toh occupancy ginne ka kharcha nahi
  const occ = rules.length ? await occupancyByNight(tx, roomTypeId, checkIn, checkOut, opts.excludeBookingId) : null;
  const weekend = new Set(hotel?.weekendDays ?? [5, 6]);
  const special = new Map(specials.map((s) => [dateKey(s.date), s]));
  const out: NightRate[] = [];
  const nights = nightsBetween(checkIn, checkOut);
  for (let i = 0; i < nights; i++) {
    const d = addDays(checkIn, i);
    const key = dateKey(d);
    const sp = special.get(key);
    if (sp) {
      out.push({ date: key, rate: Number(sp.rate), kind: "special", label: sp.label });
      continue;
    }
    const isWeekend = type.weekendRate != null && weekend.has(d.getUTCDay());
    const rate = Number(isWeekend ? type.weekendRate : type.baseRate);
    const pct = occ?.get(key);
    const rule = pct != null ? pickRule(rules, pct) : null;
    if (rule && rule.percent !== 0) {
      out.push({
        date: key,
        rate: adjustRate(rate, rule.percent),
        kind: "dynamic",
        label: `${rule.percent > 0 ? "+" : ""}${rule.percent}% · ${pct}% full`,
        before: rate,
        occupancy: pct,
      });
    } else out.push({ date: key, rate, kind: isWeekend ? "weekend" : "base", ...(pct != null ? { occupancy: pct } : {}) });
  }
  return out;
}

export function sumRates(r: NightRate[]) {
  return money(r.reduce((s, x) => s + x.rate, 0));
}

// Booking mein save karne layak (sirf date + rate)
export function toStored(r: NightRate[]) {
  return r.map((x) => ({ date: x.date, rate: x.rate }));
}

// Kai room types ka ek saath — booking form / customer page ka andaaza
export async function quoteTypes(outletId: string, checkIn: Date, checkOut: Date) {
  const types = await db.roomType.findMany({ where: { outletId, isActive: true }, select: { id: true } });
  const out: Record<string, { total: number; avg: number; nights: NightRate[] }> = {};
  for (const t of types) {
    const nights = await nightlyRates(db, t.id, checkIn, checkOut);
    const total = sumRates(nights);
    out[t.id] = { total, avg: nights.length ? money(total / nights.length) : 0, nights };
  }
  return out;
}
