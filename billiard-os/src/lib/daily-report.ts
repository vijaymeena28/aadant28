import { counterParts } from "@/lib/invoice-payments";
import { SOURCE_LABEL, TYPE_LABEL } from "@/lib/takeaway";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { istNow } from "@/lib/offers";

// Din ka hisaab — ek IST tareekh ki sale (settle hue bills), payment ka tareeka, top dishes,
// pichhle hafte ke isi din se tulna.

const DAY_MS = 86_400_000;
const IST_MS = 5.5 * 3600_000;
const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const round2 = (n: number) => Math.round(n * 100) / 100;

export interface DailyReport {
  date: string; // "2026-10-05"
  dayName: string;
  sales: number; // settle hue bills ka total
  bills: number;
  avgBill: number;
  orders: number;
  cancelled: number;
  payments: { cash: number; upi: number; card: number; other: number; online: number };
  // Kahan se bika — Dine-in / Parcel / Delivery / Zomato / Swiggy (sirf jo hua)
  channels: { key: string; label: string; sales: number; bills: number }[];
  offerDiscount: number;
  otherDiscount: number;
  topItems: { name: string; qty: number; revenue: number }[];
  lastWeekSales: number;
  changePct: number | null; // pichhle hafte ke isi din se
  openTables: number; // abhi bhi khuli tables (bill baaki)
}

// Bill kahan se — Zomato/Swiggy alag, warna order ka type (Dine-in / Parcel / Delivery)
function channelOf(inv: { orderType: string; source: string | null }) {
  if (inv.source === "ZOMATO" || inv.source === "SWIGGY") return { key: inv.source, label: SOURCE_LABEL[inv.source] };
  return { key: inv.orderType, label: TYPE_LABEL[inv.orderType] ?? inv.orderType };
}

// IST tareekh ka UTC shuru/ant
function dayRange(date: string) {
  const start = new Date(Date.parse(date + "T00:00:00Z") - IST_MS);
  return { start, end: new Date(start.getTime() + DAY_MS) };
}

async function salesOn(restaurantId: string, date: string, outletId?: string) {
  const { start, end } = dayRange(date);
  const agg = await db.invoice.aggregate({
    where: { restaurantId, ...(outletId ? { outletId } : {}), paymentStatus: "PAID", paidAt: { gte: start, lt: end } },
    _sum: { total: true },
  });
  return Number(agg._sum.total ?? 0);
}

// outletId diya ho toh sirf us branch ka; warna poore restaurant ka (raat ka notification)
export async function getDailyReport(restaurantId: string, date: string = istNow().date, outletId?: string): Promise<DailyReport> {
  const branch = outletId ? { outletId } : {};
  const branchSql = outletId ? Prisma.sql`AND o."outletId" = ${outletId}` : Prisma.empty;
  const { start, end } = dayRange(date);
  const lastWeek = new Date(Date.parse(date + "T00:00:00Z") - 7 * DAY_MS).toISOString().slice(0, 10);

  const [invoices, orders, topRows, lastWeekSales, openTables] = await Promise.all([
    db.invoice.findMany({
      where: { restaurantId, ...branch, paymentStatus: "PAID", paidAt: { gte: start, lt: end } },
      select: { total: true, paidOnline: true, paymentMethod: true, payments: true, discount: true, orderType: true, source: true },
    }),
    db.order.findMany({
      where: { restaurantId, ...branch, createdAt: { gte: start, lt: end }, status: { not: "AWAITING_PAYMENT" } },
      select: { status: true, discount: true },
    }),
    db.$queryRaw<{ name: string; qty: number; revenue: unknown }[]>`
      SELECT i."itemName" AS name, SUM(i.quantity)::int AS qty, SUM(i."totalPrice") AS revenue
      FROM order_items i JOIN orders o ON o.id = i."orderId"
      WHERE o."restaurantId" = ${restaurantId} AND o."createdAt" >= ${start} AND o."createdAt" < ${end}
        AND o.status NOT IN ('CANCELLED', 'AWAITING_PAYMENT') ${branchSql}
      GROUP BY 1 ORDER BY qty DESC, revenue DESC LIMIT 5`,
    salesOn(restaurantId, lastWeek, outletId),
    db.diningSession.count({ where: { restaurantId, ...branch, status: "ACTIVE" } }),
  ]);

  const payments = { cash: 0, upi: 0, card: 0, other: 0, online: 0 };
  let sales = 0;
  let discountTotal = 0;
  const channels = new Map<string, { key: string; label: string; sales: number; bills: number }>();
  for (const inv of invoices) {
    const total = Number(inv.total);
    const ch = channelOf(inv);
    const c = channels.get(ch.key) ?? { ...ch, sales: 0, bills: 0 };
    c.sales += total;
    c.bills += 1;
    channels.set(ch.key, c);
    const online = Number(inv.paidOnline);
    sales += total;
    discountTotal += Number(inv.discount);
    payments.online += online;
    // Split bill — har hissa apne tareeke mein
    for (const p of counterParts(inv)) {
      if (p.method === "CASH") payments.cash += p.amount;
      else if (p.method === "UPI") payments.upi += p.amount;
      else if (p.method === "CARD") payments.card += p.amount;
      else if (p.method === "ONLINE") payments.online += p.amount;
      else payments.other += p.amount;
    }
  }

  const live = orders.filter((o) => o.status !== "CANCELLED");
  const offerDiscount = round2(live.reduce((a, o) => a + Number(o.discount), 0));

  return {
    date,
    dayName: DAY_NAMES[new Date(date + "T00:00:00Z").getUTCDay()],
    sales: round2(sales),
    bills: invoices.length,
    avgBill: invoices.length ? Math.round(sales / invoices.length) : 0,
    orders: live.length,
    cancelled: orders.length - live.length,
    payments: {
      cash: round2(payments.cash),
      upi: round2(payments.upi),
      card: round2(payments.card),
      other: round2(payments.other),
      online: round2(payments.online),
    },
    channels: [...channels.values()].map((c) => ({ ...c, sales: round2(c.sales) })).sort((a, b) => b.sales - a.sales),
    offerDiscount,
    // Invoice ke discount mein offer bhi juda hai — baaki staff/reward ka
    otherDiscount: Math.max(0, round2(discountTotal - offerDiscount)),
    topItems: topRows.map((r) => ({ name: r.name, qty: Number(r.qty), revenue: round2(Number(r.revenue ?? 0)) })),
    lastWeekSales: round2(lastWeekSales),
    changePct: lastWeekSales > 0 ? Math.round(((sales - lastWeekSales) / lastWeekSales) * 100) : null,
    openTables,
  };
}

const inr = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;

// Phone notification ka chhota sandesh
export function reportSummary(r: DailyReport) {
  const pay = [
    r.payments.cash && `Cash ${inr(r.payments.cash)}`,
    r.payments.upi && `UPI ${inr(r.payments.upi)}`,
    r.payments.card && `Card ${inr(r.payments.card)}`,
    r.payments.online && `Online ${inr(r.payments.online)}`,
  ].filter(Boolean).join(" / ");
  const change = r.changePct == null ? "" : ` · ${r.changePct >= 0 ? "+" : ""}${r.changePct}% vs last ${r.dayName}`;
  const top = r.topItems[0] ? ` · Top: ${r.topItems[0].name} (${r.topItems[0].qty})` : "";
  return `${inr(r.sales)} sale · ${r.orders} orders${pay ? ` · ${pay}` : ""}${top}${change}`;
}

// WhatsApp pe share karne layak poora text
export function reportText(r: DailyReport, restaurantName: string) {
  const lines = [
    `*${restaurantName} — ${r.dayName}, ${r.date}*`,
    `Sales: ${inr(r.sales)} (${r.bills} bills, avg ${inr(r.avgBill)})`,
    `Orders: ${r.orders}${r.cancelled ? ` · Cancelled: ${r.cancelled}` : ""}`,
    `Cash ${inr(r.payments.cash)} · UPI ${inr(r.payments.upi)} · Card ${inr(r.payments.card)} · Online ${inr(r.payments.online)}${r.payments.other ? ` · Other ${inr(r.payments.other)}` : ""}`,
  ];
  if (r.offerDiscount || r.otherDiscount) lines.push(`Discounts: offers ${inr(r.offerDiscount)}, other ${inr(r.otherDiscount)}`);
  if (r.topItems.length) lines.push(`Top: ${r.topItems.slice(0, 3).map((t) => `${t.name} ${t.qty}`).join(", ")}`);
  if (r.changePct != null) lines.push(`vs last ${r.dayName}: ${r.changePct >= 0 ? "+" : ""}${r.changePct}% (${inr(r.lastWeekSales)})`);
  if (r.openTables) lines.push(`Open tables (bill pending): ${r.openTables}`);
  return lines.join("\n");
}
