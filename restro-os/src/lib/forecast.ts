import { db } from "@/lib/db";
import { DAY_SHORT, istNow } from "@/lib/offers";

// "Kal ki tayari" — kal jaise pichhle 4 din (jaise 4 Sunday) ka average:
// kitne orders, kaunsi dish kitni, sabse busy samay, aur recipe ho toh kaunsa maal kam padega.

const DAY_MS = 86_400_000;
const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const num = (v: unknown) => Number(v ?? 0) || 0;

export interface PrepForecast {
  dayName: string; // "Sunday"
  basedOn: number; // kitne pichhle din mein data mila (0–4)
  orders: number; // andaza
  items: { name: string; qty: number }[];
  busiest: string | null; // "7 PM – 9 PM"
  stock: { name: string; unit: string; have: number; need: number }[]; // jo kam pad sakta hai
}

function hourLabel(h: number) {
  const f = (x: number) => `${((x + 11) % 12) + 1} ${x % 24 < 12 ? "AM" : "PM"}`;
  return `${f(h)} – ${f((h + 2) % 24)}`;
}

export async function getPrepForecast(restaurantId: string, at: Date = new Date()): Promise<PrepForecast> {
  const today = istNow(at);
  const tomorrowDow = (today.dow + 1) % 7;
  // Kal ke din jaise pichhle 4 din (IST tareekh)
  const tomorrowMs = Date.parse(today.date + "T00:00:00Z") + DAY_MS;
  const dates = [7, 14, 21, 28].map((d) => new Date(tomorrowMs - d * DAY_MS).toISOString().slice(0, 10));
  const since = new Date(at.getTime() - 30 * DAY_MS);

  const [dayRows, itemRows, hourRows] = await Promise.all([
    db.$queryRaw<{ d: string; n: number }[]>`
      SELECT x.d, COUNT(*)::int AS n FROM (
        SELECT (((o."createdAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Kolkata')::date)::text AS d
        FROM orders o WHERE o."restaurantId" = ${restaurantId} AND o."createdAt" >= ${since}
          AND o.status NOT IN ('CANCELLED', 'AWAITING_PAYMENT')
      ) x WHERE x.d = ANY(${dates}) GROUP BY x.d`,
    db.$queryRaw<{ menuItemId: string; name: string; qty: number }[]>`
      SELECT i."menuItemId", i."itemName" AS name, SUM(i.quantity)::int AS qty
      FROM order_items i JOIN orders o ON o.id = i."orderId"
      WHERE o."restaurantId" = ${restaurantId} AND o."createdAt" >= ${since}
        AND o.status NOT IN ('CANCELLED', 'AWAITING_PAYMENT')
        AND (((o."createdAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Kolkata')::date)::text = ANY(${dates})
      GROUP BY 1, 2`,
    db.$queryRaw<{ h: number; n: number }[]>`
      SELECT EXTRACT(HOUR FROM (o."createdAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Kolkata')::int AS h, COUNT(*)::int AS n
      FROM orders o WHERE o."restaurantId" = ${restaurantId} AND o."createdAt" >= ${since}
        AND o.status NOT IN ('CANCELLED', 'AWAITING_PAYMENT')
        AND (((o."createdAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Kolkata')::date)::text = ANY(${dates})
      GROUP BY 1`,
  ]);

  // Sirf jin dino order aaye unka average — naya restaurant ho toh 0 se average na gire
  const basedOn = dayRows.filter((r) => num(r.n) > 0).length;
  const div = Math.max(1, basedOn);
  const orders = Math.round(dayRows.reduce((a, r) => a + num(r.n), 0) / div);

  // Same naam ki dish (alag variant) ek saath
  const byItem = new Map<string, { name: string; qty: number; ids: Set<string> }>();
  for (const r of itemRows) {
    const e = byItem.get(r.name) ?? { name: r.name, qty: 0, ids: new Set<string>() };
    e.qty += num(r.qty);
    e.ids.add(r.menuItemId);
    byItem.set(r.name, e);
  }
  const items = Array.from(byItem.values())
    .map((e) => ({ name: e.name, qty: Math.ceil(e.qty / div), ids: e.ids }))
    .filter((e) => e.qty > 0)
    .sort((a, b) => b.qty - a.qty);

  // Sabse busy 2 ghante
  const byHour = Array.from({ length: 24 }, (_, h) => num(hourRows.find((r) => r.h === h)?.n));
  let bestH = -1;
  let bestN = 0;
  for (let h = 0; h < 24; h++) {
    const n = byHour[h] + byHour[(h + 1) % 24];
    if (n > bestN) [bestH, bestN] = [h, n];
  }

  // Recipe se maal ka hisaab — jo kal ke liye kam pad sakta hai
  const stock: PrepForecast["stock"] = [];
  const menuItemIds = items.flatMap((i) => Array.from(i.ids));
  if (menuItemIds.length) {
    const lines = await db.recipeLine.findMany({
      where: { menuItemId: { in: menuItemIds }, stockItem: { restaurantId, isActive: true } },
      include: { stockItem: { select: { id: true, name: true, unit: true, currentQty: true } } },
    });
    const need = new Map<string, { name: string; unit: string; have: number; need: number }>();
    for (const l of lines) {
      const item = items.find((i) => i.ids.has(l.menuItemId));
      if (!item) continue;
      const e = need.get(l.stockItemId) ?? { name: l.stockItem.name, unit: l.stockItem.unit, have: num(l.stockItem.currentQty), need: 0 };
      e.need += num(l.qty) * item.qty;
      need.set(l.stockItemId, e);
    }
    for (const e of Array.from(need.values())) {
      if (e.need > e.have) stock.push({ ...e, need: Math.round(e.need * 100) / 100, have: Math.round(e.have * 100) / 100 });
    }
    stock.sort((a, b) => b.need - b.have - (a.need - a.have));
  }

  return {
    dayName: DAY_NAMES[tomorrowDow],
    basedOn,
    orders,
    items: items.slice(0, 10).map(({ name, qty }) => ({ name, qty })),
    busiest: bestH >= 0 ? hourLabel(bestH) : null,
    stock: stock.slice(0, 6),
  };
}

// Phone notification ka chhota sandesh
export function prepSummary(f: PrepForecast) {
  const top = f.items.slice(0, 3).map((i) => `${i.name} ~${i.qty}`).join(", ");
  const low = f.stock.length ? ` Low stock: ${f.stock.slice(0, 2).map((s) => s.name).join(", ")}.` : "";
  return `~${f.orders} orders expected (${DAY_SHORT[DAY_NAMES.indexOf(f.dayName)]}).${top ? ` Top: ${top}.` : ""}${f.busiest ? ` Busiest ${f.busiest}.` : ""}${low}`;
}
