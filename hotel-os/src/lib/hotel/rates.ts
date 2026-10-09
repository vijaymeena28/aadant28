import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { addDays, dateKey, money, nightsBetween } from "@/lib/hotel";

// Rate calendar — har raat ka rate: khaas din (tyohar) > weekend rate > normal rate.
// Weekend = hotel ki weekendDays (default Shukra + Shani ki raat).

type Tx = Prisma.TransactionClient | typeof db;
export type NightRate = { date: string; rate: number; kind: "base" | "weekend" | "special"; label?: string | null };

export async function nightlyRates(tx: Tx, roomTypeId: string, checkIn: Date, checkOut: Date): Promise<NightRate[]> {
  const type = await tx.roomType.findUnique({
    where: { id: roomTypeId },
    select: { baseRate: true, weekendRate: true, restaurantId: true },
  });
  if (!type) return [];
  const [hotel, specials] = await Promise.all([
    tx.restaurant.findUnique({ where: { id: type.restaurantId }, select: { weekendDays: true } }),
    tx.rateOverride.findMany({ where: { roomTypeId, date: { gte: checkIn, lt: checkOut } }, select: { date: true, rate: true, label: true } }),
  ]);
  const weekend = new Set(hotel?.weekendDays ?? [5, 6]);
  const special = new Map(specials.map((s) => [dateKey(s.date), s]));
  const out: NightRate[] = [];
  const nights = nightsBetween(checkIn, checkOut);
  for (let i = 0; i < nights; i++) {
    const d = addDays(checkIn, i);
    const key = dateKey(d);
    const sp = special.get(key);
    if (sp) out.push({ date: key, rate: Number(sp.rate), kind: "special", label: sp.label });
    else if (type.weekendRate != null && weekend.has(d.getUTCDay())) out.push({ date: key, rate: Number(type.weekendRate), kind: "weekend" });
    else out.push({ date: key, rate: Number(type.baseRate), kind: "base" });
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
