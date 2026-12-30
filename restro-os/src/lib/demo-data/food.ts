import { randomUUID } from "crypto";
import type { Prisma } from "@prisma/client";
import { chunks, r2, setCounters, type Kit } from "./kit";

// Menu + khane ke order + bill — restaurant demo aur billiard club ki canteen dono

type Food = "VEG" | "NON_VEG" | "EGG";
export interface Dish {
  name: string;
  hi?: string;
  price: number;
  food?: Food;
  best?: boolean;
  spice?: number;
  desc?: string;
  variants?: [string, number][];
  addons?: [string, number][];
}
export type Menu = { cat: string; hi?: string; items: Dish[] }[];

type Item = Dish & { id: string; cat: string; variantIds: string[] };
type Seat = { id: string; label: string };

export async function seedMenu(k: Kit, menu: Menu) {
  const { tx, O } = k;
  const items: Item[] = [];
  const cats = menu.map((c, i) => ({ id: randomUUID(), outletId: O, name: c.cat, nameHi: c.hi ?? null, sortOrder: i + 1 }));
  menu.forEach((c) => c.items.forEach((d) => items.push({ ...d, id: randomUUID(), cat: c.cat, variantIds: (d.variants ?? []).map(() => randomUUID()) })));
  await tx.menuCategory.createMany({ data: cats });
  await tx.menuItem.createMany({
    data: items.map((d, i) => ({
      id: d.id,
      outletId: O,
      categoryId: cats.find((c) => c.name === d.cat)!.id,
      name: d.name,
      nameHi: d.hi ?? null,
      description: d.desc ?? null,
      basePrice: d.price,
      foodType: d.food ?? "VEG",
      isBestseller: !!d.best,
      spiceLevel: d.spice ?? 0,
      sortOrder: i + 1,
    })),
  });
  await tx.menuVariant.createMany({ data: items.flatMap((d) => (d.variants ?? []).map(([name, price], i) => ({ id: d.variantIds[i], menuItemId: d.id, name, price, sortOrder: i + 1 }))) });
  await tx.menuAddon.createMany({ data: items.flatMap((d) => (d.addons ?? []).map(([name, price], i) => ({ menuItemId: d.id, name, price, sortOrder: i + 1 }))) });
  return items;
}

export async function seedAreas(k: Kit, areas: [name: string, prefix: string, count: number][]) {
  const { tx, O } = k;
  const seats: Seat[] = [];
  const rows = areas.map(([name], i) => ({ id: randomUUID(), outletId: O, name, sortOrder: i + 1 }));
  await tx.diningArea.createMany({ data: rows });
  const tables = areas.flatMap(([, prefix, count], i) => Array.from({ length: count }, (_, n) => ({ id: randomUUID(), outletId: O, diningAreaId: rows[i].id, label: `${prefix}${n + 1}` })));
  await tx.table.createMany({ data: tables });
  tables.forEach((t) => seats.push({ id: t.id, label: t.label }));
  return seats;
}

type Live = "NEW" | "ACCEPTED" | "PREPARING" | "READY";

export async function seedOrders(k: Kit, o: { items: Item[]; seats: Seat[]; business: string; taxPercent: number; perDay: [number, number]; live: Live[]; openAt: number; closeAt: number; regulars: number }) {
  const { tx, R, O, U } = k;
  const customers = Array.from({ length: o.regulars }, () => ({ id: randomUUID(), name: k.person(), phone: k.phone(), orders: 0, spend: 0, first: null as Date | null, last: null as Date | null, visits: [] as { at: Date; invoiceId: string }[] }));
  const sessions: Prisma.DiningSessionCreateManyInput[] = [];
  const orders: Prisma.OrderCreateManyInput[] = [];
  const lines: Prisma.OrderItemCreateManyInput[] = [];
  const history: Prisma.OrderStatusHistoryCreateManyInput[] = [];
  const kots: Prisma.KOTCreateManyInput[] = [];
  const bills: (Prisma.InvoiceCreateManyInput & { createdAt: Date })[] = [];
  const counters = new Map<string, number>();
  const next = (key: string) => {
    const n = (counters.get(key) ?? 0) + 1;
    counters.set(key, n);
    return n;
  };

  const visit = (day: number, startMin: number, seat: Seat, live?: Live) => {
    const c = k.chance(0.7) ? k.pick(customers) : null;
    const at = k.at(day, startMin);
    const sessionId = randomUUID();
    const orderId = randomUUID();
    const chosen = new Map<string, { d: Item; qty: number; v: number }>();
    for (let i = 0; i < k.int(2, 4); i++) {
      const d = k.pick(o.items);
      chosen.set(d.id, { d, qty: k.int(1, 3), v: d.variants ? k.int(0, d.variants.length - 1) : -1 });
    }
    let subtotal = 0;
    const kotItems: Prisma.InputJsonObject[] = [];
    for (const { d, qty, v } of chosen.values()) {
      const unit = v >= 0 ? d.variants![v][1] : d.price;
      const variant = v >= 0 ? d.variants![v][0] : null;
      subtotal += unit * qty;
      lines.push({ orderId, menuItemId: d.id, variantId: v >= 0 ? d.variantIds[v] : null, itemName: d.name, variantName: variant, unitPrice: unit, quantity: qty, totalPrice: unit * qty, createdAt: at });
      kotItems.push({ name: d.name, variant, qty, addons: [], instruction: null, parts: null });
    }
    const cancelled = !live && k.chance(0.03);
    const status = live ?? (cancelled ? "CANCELLED" : "COMPLETED");
    const tax = r2((subtotal * o.taxPercent) / 100);
    const total = r2(subtotal + tax);
    const day10 = k.key(day);
    orders.push({ id: orderId, orderNumber: next(`order:${R}:${day10}`), sessionId, outletId: O, restaurantId: R, tableId: seat.id, customerId: c?.id ?? null, status, subtotal, tax, total, createdAt: at, updatedAt: at });
    history.push({ orderId, toStatus: "NEW", changedAt: at });
    if (status !== "NEW") history.push({ orderId, fromStatus: "NEW", toStatus: status, changedBy: U, changedAt: new Date(at.getTime() + 3 * 60_000) });
    // Naya order abhi kitchen mein nahi gaya — KOT accept pe banta hai
    if (status !== "NEW") {
      kots.push({ kotNumber: next(`kot:${O}:${day10}`), orderId, outletId: O, tableLabel: seat.label, items: kotItems, status: status === "ACCEPTED" ? "PENDING" : status === "PREPARING" ? "PREPARING" : "COMPLETED", createdAt: at, updatedAt: at });
    }
    const closedAt = live ? null : new Date(at.getTime() + k.int(35, 60) * 60_000);
    sessions.push({ id: sessionId, tableId: seat.id, outletId: O, restaurantId: R, customerId: c?.id ?? null, status: live ? "ACTIVE" : "CLOSED", startedAt: at, closedAt });
    if (cancelled) return;
    if (c) {
      c.orders++;
      c.spend += total;
      if (!c.first || at < c.first) c.first = at;
      if (!c.last || at > c.last) c.last = at;
    }
    if (live) return;
    const discount = k.chance(0.1) ? Math.round(subtotal * 0.1) : 0;
    const taxAmount = r2(((subtotal - discount) * o.taxPercent) / 100);
    const id = randomUUID();
    bills.push({
      id, invoiceNumber: "", sessionId, restaurantId: R, outletId: O, subtotal, discount, taxPercent: o.taxPercent, taxAmount, total: r2(subtotal - discount + taxAmount),
      paymentStatus: "PAID", paymentMethod: k.pick(["CASH", "UPI", "UPI", "CARD"] as const), paidAt: closedAt, restaurantName: o.business, restaurantAddr: "Jaipur", tableLabel: seat.label,
      customerName: c?.name ?? null, customerPhone: c?.phone ?? null, notes: discount ? "Regular customer discount" : null, createdBy: U, createdAt: closedAt!, updatedAt: closedAt!,
    });
    c?.visits.push({ at: closedAt!, invoiceId: id });
  };

  for (let day = -14; day <= 0; day++) {
    const weekend = [0, 6].includes(k.weekday(day));
    const count = k.int(...o.perDay) + (weekend ? 5 : 0);
    // Aaj ke bill sirf ab tak ke samay ke
    const until = day === 0 ? k.nowMin - 65 : o.closeAt;
    if (until <= o.openAt) continue;
    const share = (until - o.openAt) / (o.closeAt - o.openAt);
    for (let i = 0; i < Math.ceil(count * share); i++) visit(day, k.int(o.openAt, until), k.pick(o.seats));
  }
  // Abhi chalu table — har ek alag
  o.live.forEach((st, i) => visit(0, Math.max(0, k.nowMin - 4 - i * 3), o.seats[(i * 3) % o.seats.length], st));

  bills.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime()).forEach((b, i) => (b.invoiceNumber = `INV-${String(i + 1).padStart(5, "0")}`));
  counters.set(`invoice:${R}`, bills.length);

  // Purane customer jo 45-80 din se nahi aaye ("bring back" list ke liye)
  const old = Array.from({ length: 12 }, () => {
    const last = k.at(-k.int(45, 80), 20 * 60);
    return { id: randomUUID(), restaurantId: R, name: k.person(), phone: k.phone(), consentGiven: true, firstVisit: k.at(-150, 1200), lastVisit: last, totalOrders: k.int(2, 8), totalSpend: k.int(900, 6000) };
  });
  const seen = customers.filter((c) => c.first);
  await tx.customer.createMany({ data: [...seen.map((c) => ({ id: c.id, restaurantId: R, name: c.name, phone: c.phone, consentGiven: true, firstVisit: c.first!, lastVisit: c.last!, totalOrders: c.orders, totalSpend: r2(c.spend) })), ...old] });
  await tx.diningSession.createMany({ data: sessions });
  await tx.order.createMany({ data: orders });
  await chunks(lines, 1500, (p) => tx.orderItem.createMany({ data: p }));
  await tx.orderStatusHistory.createMany({ data: history });
  await tx.kOT.createMany({ data: kots });
  await tx.invoice.createMany({ data: bills });
  await setCounters(tx, counters);
  return { customers: seen, bills, sessions };
}

export async function seedOffersAndLoyalty(k: Kit, customers: { id: string; visits: { at: Date; invoiceId: string }[] }[], freeItem: { id: string; name: string }) {
  const { tx, R, U } = k;
  await tx.offer.createMany({
    data: [
      { restaurantId: R, name: "Happy Hour 15% off", discountType: "PERCENT", value: 15, maxDiscount: 200, startTime: "15:00", endTime: "18:00" },
      { restaurantId: R, name: "Weekend treat", discountType: "PERCENT", value: 10, maxDiscount: 300, days: [0, 6], minBill: 1000 },
    ],
  });
  await tx.loyaltyProgram.create({ data: { restaurantId: R, enabled: true, cardName: "Demo Rewards", minBillAmount: 100 } });
  await tx.loyaltyReward.createMany({
    data: [
      { restaurantId: R, stampsRequired: 5, title: `Free ${freeItem.name}`, type: "FREE_ITEM", menuItemId: freeItem.id },
      { restaurantId: R, stampsRequired: 10, title: "₹200 off", type: "FLAT", value: 200 },
    ],
  });
  await tx.loyaltyTier.createMany({
    data: [
      { restaurantId: R, name: "Silver", minVisits: 5, discountPercent: 5, maxDiscount: 100 },
      { restaurantId: R, name: "Gold", minVisits: 10, discountPercent: 10, maxDiscount: 250 },
    ],
  });
  const cards: Prisma.LoyaltyCardCreateManyInput[] = [];
  const stamps: Prisma.LoyaltyStampCreateManyInput[] = [];
  for (const c of customers) {
    if (!c.visits.length) continue;
    const id = randomUUID();
    const visits = [...c.visits].sort((a, b) => a.at.getTime() - b.at.getTime()).slice(0, 9);
    cards.push({ id, restaurantId: R, customerId: c.id, stamps: visits.length, totalStamps: visits.length, lastStampAt: visits[visits.length - 1].at });
    for (const v of visits) stamps.push({ cardId: id, source: "AUTO", invoiceId: v.invoiceId, givenBy: U, createdAt: v.at });
  }
  await tx.loyaltyCard.createMany({ data: cards });
  await tx.loyaltyStamp.createMany({ data: stamps });
}

// Kachcha maal — supplier, stock, recipe, kharid. "low" wale item alert dikhate hain
export async function seedStock(k: Kit, items: Item[], stock: [name: string, unit: string, category: string, qty: number, low: number, cost: number][], recipes: Record<string, [string, number][]>) {
  const { tx, R, U } = k;
  const suppliers = ["City Dairy", "Fresh Vegetables", "Grocery Mart"].map((name) => ({ id: randomUUID(), restaurantId: R, name, phone: k.phone() }));
  await tx.supplier.createMany({ data: suppliers });
  const rows = stock.map(([name, unit, category, qty, low, cost], i) => ({ id: randomUUID(), restaurantId: R, name, unit, category, currentQty: qty, lowStockLevel: low, avgCost: cost, supplierId: suppliers[i % 3].id }));
  await tx.stockItem.createMany({ data: rows });
  await tx.stockMove.createMany({
    data: rows.flatMap((s) => [
      { restaurantId: R, stockItemId: s.id, type: "OPENING" as const, qty: r2(s.currentQty * 0.4), unitCost: s.avgCost, totalCost: r2(s.currentQty * 0.4 * s.avgCost), reason: "Opening stock", createdBy: U, createdAt: k.at(-14, 540) },
      { restaurantId: R, stockItemId: s.id, type: "PURCHASE" as const, qty: r2(s.currentQty * 0.6), unitCost: s.avgCost, totalCost: r2(s.currentQty * 0.6 * s.avgCost), supplierId: s.supplierId, billNo: `B-${k.int(1000, 9999)}`, createdBy: U, createdAt: k.at(-3, 560) },
    ]),
  });
  const lines = Object.entries(recipes).flatMap(([dish, parts]) => {
    const item = items.find((d) => d.name === dish);
    return item ? parts.map(([name, qty]) => ({ menuItemId: item.id, stockItemId: rows.find((s) => s.name === name)!.id, qty })) : [];
  });
  await tx.recipeLine.createMany({ data: lines });
  await tx.inventorySettings.create({ data: { restaurantId: R, autoDeduct: true } });
}
