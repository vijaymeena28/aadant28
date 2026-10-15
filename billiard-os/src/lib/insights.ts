import { db } from "@/lib/db";

// ROI card (is mahine) + Insights page (pichhle 60 din) — sab asli, naapne layak numbers.
// Koi "AADANT28 ki wajah se itna kamaya" jaisa andaza nahi — sirf jo gina ja sakta hai.

const IST_MS = 5.5 * 60 * 60 * 1000;
const DAY_MS = 86400000;

// IST mahine ki pehli tareekh 00:00 (UTC Date)
export function istMonthStart(monthsAgo = 0, now = new Date()) {
  const ist = new Date(now.getTime() + IST_MS);
  const d = new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth() - monthsAgo, 1));
  return new Date(d.getTime() - IST_MS);
}

const num = (v: unknown) => Number(v ?? 0) || 0;

export interface RoiStats {
  monthLabel: string;
  repeatCustomers: number;
  repeatRevenue: number;
  recoveredCustomers: number;
  upsells: number;
  upsellRevenue: number;
  qrOrders: number;
  qrRevenue: number;
  rewardsRedeemed: number;
  wastage: number;
  wastagePrev: number;
  totalOrders: number;
}

export async function getRoiStats(restaurantId: string): Promise<RoiStats> {
  const from = istMonthStart(0);
  const prevFrom = istMonthStart(1);

  const [repeat, recovered, upsell, qr, rewards, waste, total] = await Promise.all([
    // Is mahine 2+ alag visits (table sessions) wale customers + unke orders ka total
    db.$queryRaw<{ n: number; revenue: unknown }[]>`
      SELECT COUNT(*)::int AS n, COALESCE(SUM(spend), 0) AS revenue FROM (
        SELECT o."customerId", COUNT(DISTINCT o."sessionId") AS visits, SUM(o.total) AS spend
        FROM orders o
        WHERE o."restaurantId" = ${restaurantId} AND o."createdAt" >= ${from}
          AND o."customerId" IS NOT NULL AND o.status NOT IN ('CANCELLED', 'AWAITING_PAYMENT')
        GROUP BY o."customerId"
      ) t WHERE visits >= 2`,
    // Is mahine aaye, aur pichhla order 30+ din pehle tha (wapas laaye gaye customers)
    db.$queryRaw<{ n: number }[]>`
      SELECT COUNT(*)::int AS n FROM (
        SELECT o."customerId", MIN(o."createdAt") AS first_this_month
        FROM orders o
        WHERE o."restaurantId" = ${restaurantId} AND o."createdAt" >= ${from}
          AND o."customerId" IS NOT NULL AND o.status NOT IN ('CANCELLED', 'AWAITING_PAYMENT')
        GROUP BY o."customerId"
      ) m
      WHERE EXISTS (
        SELECT 1 FROM orders p
        WHERE p."customerId" = m."customerId" AND p.status NOT IN ('CANCELLED', 'AWAITING_PAYMENT')
          AND p."createdAt" < m.first_this_month
      )
      AND NOT EXISTS (
        SELECT 1 FROM orders p
        WHERE p."customerId" = m."customerId" AND p.status NOT IN ('CANCELLED', 'AWAITING_PAYMENT')
          AND p."createdAt" < m.first_this_month AND p."createdAt" >= m.first_this_month - interval '30 days'
      )`,
    // "Goes well with" sujhav se judi dishes
    db.$queryRaw<{ n: number; revenue: unknown }[]>`
      SELECT COUNT(*)::int AS n, COALESCE(SUM(i."totalPrice"), 0) AS revenue
      FROM order_items i JOIN orders o ON o.id = i."orderId"
      WHERE o."restaurantId" = ${restaurantId} AND o."createdAt" >= ${from}
        AND o.status NOT IN ('CANCELLED', 'AWAITING_PAYMENT') AND i.upsell = true`,
    // Customer ne khud QR se diye orders (pehli history row mein staff ka naam nahi)
    db.$queryRaw<{ n: number; revenue: unknown }[]>`
      SELECT COUNT(*)::int AS n, COALESCE(SUM(o.total), 0) AS revenue
      FROM orders o
      WHERE o."restaurantId" = ${restaurantId} AND o."createdAt" >= ${from}
        AND o.status NOT IN ('CANCELLED', 'AWAITING_PAYMENT')
        AND NOT EXISTS (
          SELECT 1 FROM order_status_history h
          WHERE h."orderId" = o.id AND h."fromStatus" IS NULL AND h."changedBy" IS NOT NULL
        )`,
    db.$queryRaw<{ n: number }[]>`
      SELECT COUNT(*)::int AS n FROM loyalty_redemptions r JOIN loyalty_cards c ON c.id = r."cardId"
      WHERE c."restaurantId" = ${restaurantId} AND r."createdAt" >= ${from}`,
    // Wastage ₹ — is mahine aur pichhle mahine
    db.$queryRaw<{ cur: unknown; prev: unknown }[]>`
      SELECT
        COALESCE(SUM(ABS(COALESCE(m."totalCost", m.qty * COALESCE(m."unitCost", s."avgCost")))) FILTER (WHERE m."createdAt" >= ${from}), 0) AS cur,
        COALESCE(SUM(ABS(COALESCE(m."totalCost", m.qty * COALESCE(m."unitCost", s."avgCost")))) FILTER (WHERE m."createdAt" < ${from}), 0) AS prev
      FROM stock_moves m JOIN stock_items s ON s.id = m."stockItemId"
      WHERE m."restaurantId" = ${restaurantId} AND m.type = 'WASTAGE' AND m."createdAt" >= ${prevFrom}`,
    db.order.count({
      where: { restaurantId, createdAt: { gte: from }, status: { notIn: ["CANCELLED", "AWAITING_PAYMENT"] } },
    }),
  ]);

  return {
    monthLabel: from.toLocaleDateString("en-IN", { month: "long", timeZone: "Asia/Kolkata" }),
    repeatCustomers: num(repeat[0]?.n),
    repeatRevenue: num(repeat[0]?.revenue),
    recoveredCustomers: num(recovered[0]?.n),
    upsells: num(upsell[0]?.n),
    upsellRevenue: num(upsell[0]?.revenue),
    qrOrders: num(qr[0]?.n),
    qrRevenue: num(qr[0]?.revenue),
    rewardsRedeemed: num(rewards[0]?.n),
    wastage: num(waste[0]?.cur),
    wastagePrev: num(waste[0]?.prev),
    totalOrders: total,
  };
}

// ---------------------------------------------------------------------------
// Insights — pichhle 60 din ke orders se seedhi baatein

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MIN_ORDERS = 20;

export interface Insights {
  orders: number;
  enoughData: boolean;
  byDay: { day: string; orders: number }[];
  byHour: { hour: number; orders: number }[];
  busiest: { day: string | null; hour: string | null };
  dayHighlights: { item: string; day: string; liftPct: number }[];
  categories: { name: string; sharePct: number }[];
  topItems: { name: string; qty: number; revenue: number }[];
  slowItems: { id: string; name: string; qty: number }[];
}

function hourLabel(h: number) {
  const f = (x: number) => `${((x + 11) % 12) + 1} ${x < 12 || x === 24 ? "AM" : "PM"}`;
  return `${f(h)} – ${f((h + 2) % 24)}`;
}

export async function getInsights(restaurantId: string): Promise<Insights> {
  const since = new Date(Date.now() - 60 * DAY_MS);
  const since30 = new Date(Date.now() - 30 * DAY_MS);

  const [orderCount, byDayRows, byHourRows, itemDayRows, catRows, sessionCount, topRows, slowRows] = await Promise.all([
    db.order.count({ where: { restaurantId, createdAt: { gte: since }, status: { notIn: ["CANCELLED", "AWAITING_PAYMENT"] } } }),
    db.$queryRaw<{ dow: number; n: number }[]>`
      SELECT EXTRACT(DOW FROM (o."createdAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Kolkata')::int AS dow, COUNT(*)::int AS n
      FROM orders o WHERE o."restaurantId" = ${restaurantId} AND o."createdAt" >= ${since}
        AND o.status NOT IN ('CANCELLED', 'AWAITING_PAYMENT')
      GROUP BY 1`,
    db.$queryRaw<{ h: number; n: number }[]>`
      SELECT EXTRACT(HOUR FROM (o."createdAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Kolkata')::int AS h, COUNT(*)::int AS n
      FROM orders o WHERE o."restaurantId" = ${restaurantId} AND o."createdAt" >= ${since}
        AND o.status NOT IN ('CANCELLED', 'AWAITING_PAYMENT')
      GROUP BY 1`,
    // Har dish — kis din kitni biki
    db.$queryRaw<{ name: string; dow: number; qty: number }[]>`
      SELECT i."itemName" AS name, EXTRACT(DOW FROM (o."createdAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Kolkata')::int AS dow, SUM(i.quantity)::int AS qty
      FROM order_items i JOIN orders o ON o.id = i."orderId"
      WHERE o."restaurantId" = ${restaurantId} AND o."createdAt" >= ${since}
        AND o.status NOT IN ('CANCELLED', 'AWAITING_PAYMENT')
      GROUP BY 1, 2`,
    // Kitni table-visits mein har category se kuch mangaya gaya
    db.$queryRaw<{ name: string; sessions: number }[]>`
      SELECT c.name, COUNT(DISTINCT o."sessionId")::int AS sessions
      FROM order_items i
      JOIN orders o ON o.id = i."orderId"
      JOIN menu_items m ON m.id = i."menuItemId"
      JOIN menu_categories c ON c.id = m."categoryId"
      WHERE o."restaurantId" = ${restaurantId} AND o."createdAt" >= ${since}
        AND o.status NOT IN ('CANCELLED', 'AWAITING_PAYMENT')
      GROUP BY c.name`,
    db.$queryRaw<{ n: number }[]>`
      SELECT COUNT(DISTINCT o."sessionId")::int AS n FROM orders o
      WHERE o."restaurantId" = ${restaurantId} AND o."createdAt" >= ${since}
        AND o.status NOT IN ('CANCELLED', 'AWAITING_PAYMENT')`,
    db.$queryRaw<{ name: string; qty: number; revenue: unknown }[]>`
      SELECT i."itemName" AS name, SUM(i.quantity)::int AS qty, SUM(i."totalPrice") AS revenue
      FROM order_items i JOIN orders o ON o.id = i."orderId"
      WHERE o."restaurantId" = ${restaurantId} AND o."createdAt" >= ${since30}
        AND o.status NOT IN ('CANCELLED', 'AWAITING_PAYMENT')
      GROUP BY 1 ORDER BY revenue DESC LIMIT 5`,
    // Menu mein 30+ din se hai par pichhle 30 din mein 2 se kam bika
    db.$queryRaw<{ id: string; name: string; qty: number }[]>`
      SELECT m.id, m.name, COALESCE(SUM(i.quantity) FILTER (WHERE o.id IS NOT NULL), 0)::int AS qty
      FROM menu_items m
      JOIN menu_categories c ON c.id = m."categoryId"
      JOIN outlets ot ON ot.id = m."outletId"
      LEFT JOIN order_items i ON i."menuItemId" = m.id
      LEFT JOIN orders o ON o.id = i."orderId" AND o."createdAt" >= ${since30} AND o.status NOT IN ('CANCELLED', 'AWAITING_PAYMENT')
      WHERE ot."restaurantId" = ${restaurantId} AND m."isAvailable" = true AND c."isActive" = true AND m."createdAt" < ${since30}
      GROUP BY m.id, m.name
      HAVING COALESCE(SUM(i.quantity) FILTER (WHERE o.id IS NOT NULL), 0) < 2
      ORDER BY qty ASC, m.name LIMIT 8`,
  ]);

  const byDay = DAYS.map((day, i) => ({ day, orders: num(byDayRows.find((r) => r.dow === i)?.n) }));
  const byHour = Array.from({ length: 24 }, (_, h) => ({ hour: h, orders: num(byHourRows.find((r) => r.h === h)?.n) }));
  const bestDay = byDay.reduce((a, b) => (b.orders > a.orders ? b : a), byDay[0]);
  // Sabse busy 2 ghante
  let bestH = -1;
  let bestN = 0;
  for (let h = 0; h < 24; h++) {
    const n = byHour[h].orders + byHour[(h + 1) % 24].orders;
    if (n > bestN) [bestH, bestN] = [h, n];
  }

  // Dish jo kisi ek din baaki dino ke average se 20%+ zyada bikti hai
  const perItem = new Map<string, number[]>();
  for (const r of itemDayRows) {
    const arr = perItem.get(r.name) ?? Array(7).fill(0);
    arr[r.dow] = num(r.qty);
    perItem.set(r.name, arr);
  }
  const dayHighlights: Insights["dayHighlights"] = [];
  for (const [item, arr] of Array.from(perItem.entries())) {
    const total = arr.reduce((a, b) => a + b, 0);
    if (total < 10) continue;
    const best = arr.indexOf(Math.max(...arr));
    const othersAvg = (total - arr[best]) / 6;
    if (arr[best] < 5 || othersAvg <= 0) continue;
    const lift = Math.round((arr[best] / othersAvg - 1) * 100);
    if (lift >= 20) dayHighlights.push({ item, day: DAYS[best], liftPct: lift });
  }
  dayHighlights.sort((a, b) => b.liftPct - a.liftPct);

  const sessions = num(sessionCount[0]?.n);
  const categories = catRows
    .map((r) => ({ name: r.name, sharePct: sessions ? Math.round((num(r.sessions) / sessions) * 100) : 0 }))
    .sort((a, b) => b.sharePct - a.sharePct);

  return {
    orders: orderCount,
    enoughData: orderCount >= MIN_ORDERS,
    byDay,
    byHour,
    busiest: { day: bestDay.orders ? bestDay.day : null, hour: bestH >= 0 ? hourLabel(bestH) : null },
    dayHighlights: dayHighlights.slice(0, 5),
    categories,
    topItems: topRows.map((r) => ({ name: r.name, qty: num(r.qty), revenue: num(r.revenue) })),
    slowItems: slowRows.map((r) => ({ id: r.id, name: r.name, qty: num(r.qty) })),
  };
}
