import { db } from "@/lib/db";

// Loyalty level (Silver / Gold / Platinum) — itni pichhli visits ke baad har order pe apne aap % chhoot.
// Visit = customer ki poori hui (bill settle) table baithak; ek baithak ke kai order = ek visit.

export interface Tier {
  id: string;
  name: string;
  minVisits: number;
  discountPercent: number;
  maxDiscount: number | null;
}

export async function getTiers(restaurantId: string): Promise<Tier[]> {
  const rows = await db.loyaltyTier.findMany({ where: { restaurantId }, orderBy: { minVisits: "asc" } });
  return rows.map((t) => ({
    id: t.id,
    name: t.name,
    minVisits: t.minVisits,
    discountPercent: Number(t.discountPercent),
    maxDiscount: t.maxDiscount == null ? null : Number(t.maxDiscount),
  }));
}

// Kai customers ki visits ek query mein
export async function visitsOf(customerIds: string[]): Promise<Map<string, number>> {
  const ids = Array.from(new Set(customerIds.filter(Boolean)));
  if (!ids.length) return new Map();
  const rows = await db.diningSession.groupBy({
    by: ["customerId"],
    where: { customerId: { in: ids }, status: "CLOSED", orders: { some: { status: { notIn: ["CANCELLED", "AWAITING_PAYMENT"] } } } },
    _count: { _all: true },
  });
  return new Map(rows.map((r) => [r.customerId as string, r._count._all]));
}

// Sabse ooncha level jahan tak visits pahunchi
export function tierFor(visits: number, tiers: Tier[]) {
  let current: Tier | null = null;
  for (const t of tiers) if (visits >= t.minVisits) current = t;
  const next = tiers.find((t) => t.minVisits > visits) ?? null;
  return { current, next, visitsToNext: next ? next.minVisits - visits : 0 };
}

// Order pe level ki chhoot (poore order pe, max limit ke saath)
export function tierDiscount(t: Tier, subtotal: number) {
  let d = (subtotal * t.discountPercent) / 100;
  if (t.maxDiscount) d = Math.min(d, t.maxDiscount);
  return Math.round(Math.min(d, subtotal) * 100) / 100;
}

// Phone se customer ka level (order banate waqt)
export async function tierForPhone(restaurantId: string, phone: string | undefined | null) {
  if (!phone || !/^[6-9]\d{9}$/.test(phone)) return null;
  const tiers = await getTiers(restaurantId);
  if (!tiers.length) return null;
  const customer = await db.customer.findUnique({ where: { restaurantId_phone: { restaurantId, phone } }, select: { id: true } });
  if (!customer) return null;
  const visits = (await visitsOf([customer.id])).get(customer.id) ?? 0;
  return { visits, tiers, ...tierFor(visits, tiers) };
}
