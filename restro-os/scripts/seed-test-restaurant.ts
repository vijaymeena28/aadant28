// Test restaurant ka demo data — test@cafora28.com ke restaurant mein tables, menu, ±15 din ke orders/bills, customers, loyalty, inventory, staff.
// Chalao: DATABASE_URL="<db>" npx tsx scripts/seed-test-restaurant.ts   (dobara chalao toh ruk jaata hai — data pehle se hai)
import { randomUUID } from "crypto";
import { PrismaClient, Prisma } from "@prisma/client";

const db = new PrismaClient();
const TEST_EMAIL = "test@cafora28.com";
const DAY = 86_400_000;
const IST = 5.5 * 3600_000;
const TAX = 5;

let seed = 82;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const pick = <T,>(a: readonly T[]) => a[Math.floor(rnd() * a.length)];
const int = (lo: number, hi: number) => lo + Math.floor(rnd() * (hi - lo + 1));
const chance = (p: number) => rnd() < p;
const r2 = (v: number) => Math.round(v * 100) / 100;

const todayKey = new Date(Date.now() + IST).toISOString().slice(0, 10);
const TODAY = new Date(`${todayKey}T00:00:00Z`);
const dkey = (offset: number) => new Date(TODAY.getTime() + offset * DAY).toISOString().slice(0, 10);
// IST samay (minute) us din pe → UTC Date
const at = (offset: number, minutes: number) => new Date(TODAY.getTime() + offset * DAY + minutes * 60_000 - IST);

const FIRST = ["Rahul", "Priya", "Amit", "Neha", "Vikas", "Pooja", "Rohit", "Anjali", "Suresh", "Kavita", "Arjun", "Sneha", "Manish", "Ritu", "Deepak", "Meena", "Sanjay", "Nisha", "Karan", "Divya", "Ajay", "Swati", "Rakesh", "Komal", "Vijay", "Shalini", "Nitin", "Payal", "Gaurav", "Simran", "Harish", "Jyoti", "Mohit", "Aarti", "Prakash", "Rekha", "Ankit", "Sonal", "Yogesh", "Tanvi"];
const LAST = ["Sharma", "Verma", "Gupta", "Meena", "Singh", "Agarwal", "Jain", "Patel", "Yadav", "Choudhary", "Mehta", "Rathore", "Saini", "Joshi", "Kumar", "Bansal", "Mishra", "Khandelwal"];
const NOTES = ["Less spicy", "Extra spicy", "No onion", "Jain", "Less oil", "Extra butter"];

type V = [string, number];
type NewItem = { name: string; hi?: string; price: number; food?: "VEG" | "NON_VEG" | "EGG"; best?: boolean; spice?: number; variants?: V[]; addons?: V[]; desc?: string };
const MENU: { cat: string; hi: string; items: NewItem[] }[] = [
  { cat: "Soups", hi: "सूप", items: [
    { name: "Tomato Soup", hi: "टमाटर सूप", price: 140 }, { name: "Sweet Corn Soup", price: 150 }, { name: "Hot & Sour Soup", price: 160, spice: 2 }, { name: "Manchow Soup", price: 160, spice: 1 },
  ] },
  { cat: "Starters", hi: "स्टार्टर", items: [
    { name: "Paneer Tikka", hi: "पनीर टिक्का", price: 320, best: true, spice: 1, variants: [["Half", 220], ["Full", 320]], addons: [["Extra mint chutney", 20]] },
    { name: "Hara Bhara Kabab", price: 260, variants: [["Half", 180], ["Full", 260]] },
    { name: "Crispy Corn", price: 240, spice: 1 },
    { name: "Veg Seekh Kabab", price: 280 },
    { name: "Tandoori Mushroom", price: 300, spice: 1 },
    { name: "Chicken Tikka", hi: "चिकन टिक्का", price: 380, food: "NON_VEG", best: true, spice: 2, variants: [["Half", 260], ["Full", 380]] },
    { name: "Tandoori Chicken", price: 450, food: "NON_VEG", spice: 2, variants: [["Half", 300], ["Full", 450]] },
    { name: "Egg Pakoda", price: 180, food: "EGG" },
    { name: "Masala Papad", price: 80 },
    { name: "Dahi Kabab", price: 290 },
  ] },
  { cat: "Chinese", hi: "चाइनीज़", items: [
    { name: "Veg Manchurian", price: 260, spice: 1, variants: [["Dry", 260], ["Gravy", 280]] },
    { name: "Chilli Paneer", price: 300, best: true, spice: 2, variants: [["Dry", 300], ["Gravy", 320]] },
    { name: "Veg Hakka Noodles", price: 240, addons: [["Extra veggies", 40], ["Schezwan sauce", 30]] },
    { name: "Schezwan Fried Rice", price: 250, spice: 2 },
    { name: "Spring Roll", price: 220 },
    { name: "Chilli Chicken", price: 340, food: "NON_VEG", spice: 2 },
    { name: "Honey Chilli Potato", price: 230 },
    { name: "Veg Momos", price: 180, variants: [["Steamed", 180], ["Fried", 200], ["Tandoori", 240]] },
  ] },
  { cat: "Pizza & Burgers", hi: "पिज़्ज़ा और बर्गर", items: [
    { name: "Margherita Pizza", price: 280, variants: [["Regular", 280], ["Medium", 420], ["Large", 560]], addons: [["Extra cheese", 60], ["Jalapeno", 40], ["Olives", 40]] },
    { name: "Farmhouse Pizza", price: 340, best: true, variants: [["Regular", 340], ["Medium", 480], ["Large", 620]], addons: [["Extra cheese", 60]] },
    { name: "Paneer Makhani Pizza", price: 360, variants: [["Regular", 360], ["Medium", 520]] },
    { name: "Aloo Tikki Burger", price: 140, addons: [["Cheese slice", 30]] },
    { name: "Paneer Burger", price: 180, addons: [["Cheese slice", 30]] },
    { name: "French Fries", price: 130, variants: [["Regular", 130], ["Peri Peri", 150]] },
  ] },
  { cat: "Thali & Combos", hi: "थाली", items: [
    { name: "Rajasthani Thali", hi: "राजस्थानी थाली", price: 450, best: true, desc: "Dal Baati, Gatta, Ker Sangri, Churma, Roti, Rice, Papad" },
    { name: "Executive Veg Thali", price: 320, desc: "2 Sabji, Dal, Rice, 4 Roti, Salad, Sweet" },
    { name: "Mini Thali", price: 220, desc: "1 Sabji, Dal, Rice, 2 Roti" },
  ] },
  { cat: "Beverages", hi: "पेय", items: [
    { name: "Masala Chai", hi: "मसाला चाय", price: 40, best: true },
    { name: "Filter Coffee", price: 70 },
    { name: "Cold Coffee", price: 140, addons: [["Ice cream scoop", 40]] },
    { name: "Sweet Lassi", hi: "मीठी लस्सी", price: 90, variants: [["Regular", 90], ["Jumbo", 130]] },
    { name: "Chaas", price: 50 },
    { name: "Fresh Lime Soda", price: 90, variants: [["Sweet", 90], ["Salted", 90], ["Mixed", 90]] },
    { name: "Mango Shake", price: 130 },
    { name: "Oreo Shake", price: 150 },
    { name: "Mineral Water", price: 30 },
    { name: "Soft Drink", price: 50, variants: [["Coke", 50], ["Sprite", 50], ["Thums Up", 50]] },
  ] },
  { cat: "Desserts", hi: "मिठाई", items: [
    { name: "Gulab Jamun", hi: "गुलाब जामुन", price: 80, variants: [["2 pcs", 80], ["4 pcs", 150]] },
    { name: "Rasmalai", price: 120 },
    { name: "Moong Dal Halwa", price: 150, best: true },
    { name: "Brownie with Ice Cream", price: 190 },
    { name: "Kulfi Falooda", price: 160 },
    { name: "Vanilla Ice Cream", price: 90 },
  ] },
];

async function main() {
  const user = await db.user.findUniqueOrThrow({ where: { email: TEST_EMAIL } });
  const ru = await db.restaurantUser.findFirst({ where: { userId: user.id, restaurant: { businessType: "RESTAURANT" } }, include: { restaurant: true } });
  if (!ru) throw new Error("Test account ka restaurant nahi mila");
  const rest = ru.restaurant;
  const outlet = await db.outlet.findFirstOrThrow({ where: { restaurantId: rest.id }, orderBy: { createdAt: "asc" } });
  const R = rest.id, O = outlet.id, U = user.id;
  if (await db.diningArea.findFirst({ where: { outletId: O, name: "Rooftop" } })) {
    console.log("Demo data pehle se hai — kuch nahi kiya.");
    return;
  }
  console.log(`Restaurant: ${rest.name} / ${outlet.name} · aaj ${todayKey}`);
  await db.restaurant.update({ where: { id: R }, data: { taxPercent: TAX, city: rest.city || "Jaipur" } });

  // ---- Areas + tables
  const AREAS: [string, string, number][] = [["Ground Floor", "G", 10], ["Rooftop", "R", 8], ["Family Hall", "F", 6], ["Outdoor", "O", 4], ["Takeaway Counter", "P", 3]];
  const areaCount = await db.diningArea.count({ where: { outletId: O } });
  for (const [i, [name, prefix, n]] of AREAS.entries()) {
    const a = await db.diningArea.create({ data: { outletId: O, name, sortOrder: areaCount + i + 1 } });
    await db.table.createMany({ data: Array.from({ length: n }, (_, k) => ({ outletId: O, diningAreaId: a.id, label: `${prefix}${k + 1}` })) });
  }
  const tables = await db.table.findMany({ where: { outletId: O, isActive: true }, select: { id: true, label: true } });
  console.log(`Tables: ${tables.length}`);

  // ---- Menu
  const catCount = await db.menuCategory.count({ where: { outletId: O } });
  for (const [ci, c] of MENU.entries()) {
    const cat = await db.menuCategory.create({ data: { outletId: O, name: c.cat, nameHi: c.hi, sortOrder: catCount + ci + 1 } });
    for (const [ii, it] of c.items.entries()) {
      await db.menuItem.create({
        data: {
          categoryId: cat.id, outletId: O, name: it.name, nameHi: it.hi ?? null, description: it.desc ?? null, basePrice: it.price,
          foodType: it.food ?? "VEG", isBestseller: !!it.best, spiceLevel: it.spice ?? 0, sortOrder: ii + 1,
          variants: it.variants ? { create: it.variants.map(([name, price], k) => ({ name, price, sortOrder: k + 1 })) } : undefined,
          addons: it.addons ? { create: it.addons.map(([name, price], k) => ({ name, price, sortOrder: k + 1 })) } : undefined,
        },
      });
    }
  }
  const menu = await db.menuItem.findMany({ where: { outletId: O, isAvailable: true }, include: { variants: true, addons: true, category: { select: { name: true } } } });
  console.log(`Menu items: ${menu.length}`);
  const byCat = (names: string[]) => menu.filter((m) => names.includes(m.category.name));
  const mains = byCat(["Kuch Alag", "Dal", "Thali & Combos"]);
  const breads = byCat(["Indian Breads"]);
  const southIndian = byCat(["Dakshin Se - Dosas", "Idli, Vada & Uttapams"]);
  const starters = byCat(["Starters", "Chinese", "Soups"]);
  const fast = byCat(["Pizza & Burgers", "Chinese"]);
  const drinks = byCat(["Beverages"]);
  const sweets = byCat(["Desserts"]);
  const rice = byCat(["Chawal"]);

  // ---- Customers
  const customers: { id: string; name: string; phone: string; orders: number; spend: number; first: Date | null; last: Date | null; stampDays: Set<string>; stampTimes: { at: Date; invoiceId: string }[] }[] = [];
  const used = new Set((await db.customer.findMany({ where: { restaurantId: R }, select: { phone: true } })).map((c) => c.phone));
  const newCustomer = () => {
    let phone = "";
    do phone = `${pick(["9", "8", "7"])}${int(100000000, 999999999)}`; while (used.has(phone));
    used.add(phone);
    const c: (typeof customers)[number] = { id: randomUUID(), name: `${pick(FIRST)} ${pick(LAST)}`, phone, orders: 0, spend: 0, first: null, last: null, stampDays: new Set<string>(), stampTimes: [] };
    customers.push(c);
    return c;
  };
  const regulars = Array.from({ length: 60 }, newCustomer);

  // ---- Orders / sessions / bills
  const sessions: Prisma.DiningSessionCreateManyInput[] = [];
  const orders: Prisma.OrderCreateManyInput[] = [];
  const items: Prisma.OrderItemCreateManyInput[] = [];
  const addons: Prisma.OrderItemAddonCreateManyInput[] = [];
  const history: Prisma.OrderStatusHistoryCreateManyInput[] = [];
  const kots: Prisma.KOTCreateManyInput[] = [];
  const invoices: Prisma.InvoiceCreateManyInput[] = [];
  const sold = new Map<string, { qty: number; orderId: string; at: Date }[]>(); // menuItemId → bikri (inventory)
  const dayCounters = new Map<string, { order: number; kot: number }>();
  const nextNum = (k: string, field: "order" | "kot") => {
    const c = dayCounters.get(k) ?? { order: 0, kot: 0 };
    c[field]++;
    dayCounters.set(k, c);
    return c[field];
  };

  const makeLines = (mealMin: number, takeaway: boolean) => {
    const lines: { m: (typeof menu)[number]; qty: number; variant?: { id: string; name: string; price: number }; addons: { name: string; price: number }[]; note?: string }[] = [];
    const add = (pool: typeof menu, qty = 1) => {
      if (!pool.length) return;
      const m = pick(pool);
      const v = m.variants.length ? pick(m.variants) : undefined;
      const ad = m.addons.length && chance(0.3) ? [pick(m.addons)] : [];
      lines.push({ m, qty, variant: v ? { id: v.id, name: v.name, price: Number(v.price) } : undefined, addons: ad.map((a) => ({ name: a.name, price: Number(a.price) })), note: chance(0.1) ? pick(NOTES) : undefined });
    };
    const breakfast = mealMin < 12 * 60;
    if (breakfast || chance(0.25)) { add(southIndian, int(1, 2)); add(drinks, int(1, 2)); return lines; }
    if (takeaway || chance(0.2)) { add(fast, int(1, 2)); if (chance(0.6)) add(drinks, int(1, 2)); return lines; }
    if (chance(0.5)) add(starters);
    add(mains); if (chance(0.6)) add(mains);
    add(breads, int(2, 6));
    if (chance(0.4)) add(rice);
    if (chance(0.5)) add(drinks, int(1, 3));
    if (chance(0.3)) add(sweets, int(1, 2));
    return lines;
  };

  const invPrev = (await db.counter.findUnique({ where: { key: `invoice:${R}` } }))?.value ?? 0;
  let invSeq = invPrev;
  const pendingInvoices: { inv: Prisma.InvoiceCreateManyInput; at: Date }[] = [];

  const buildSession = (offset: number, startMin: number, live?: "NEW" | "ACCEPTED" | "PREPARING" | "READY") => {
    const takeawayTables = tables.filter((t) => t.label.startsWith("P"));
    const takeaway = chance(0.12);
    const table = takeaway ? pick(takeawayTables) : pick(tables.filter((t) => !t.label.startsWith("P")));
    const cust = chance(0.65) ? (chance(0.3) ? pick(regulars) : newCustomer()) : null;
    const sid = randomUUID();
    const started = at(offset, startMin);
    const rounds = takeaway ? 1 : chance(0.3) ? 2 : 1;
    const sOrders: { id: string; subtotal: number; tax: number; total: number; status: string; at: Date }[] = [];
    const dk = dkey(offset);
    for (let rd = 1; rd <= rounds; rd++) {
      const oAt = new Date(started.getTime() + (rd - 1) * int(15, 35) * 60_000);
      const lines = makeLines(startMin, takeaway);
      if (!lines.length) continue;
      const oid = randomUUID();
      let subtotal = 0;
      for (const l of lines) {
        const unit = (l.variant?.price ?? Number(l.m.basePrice)) + l.addons.reduce((s, a) => s + a.price, 0);
        const iid = randomUUID();
        items.push({ id: iid, orderId: oid, menuItemId: l.m.id, variantId: l.variant?.id ?? null, itemName: l.m.name, variantName: l.variant?.name ?? null, unitPrice: unit, quantity: l.qty, totalPrice: unit * l.qty, specialInstruction: l.note ?? null, createdAt: oAt });
        for (const a of l.addons) addons.push({ orderItemId: iid, addonName: a.name, addonPrice: a.price, quantity: 1 });
        subtotal += unit * l.qty;
        const arr = sold.get(l.m.id) ?? [];
        arr.push({ qty: l.qty, orderId: oid, at: oAt });
        sold.set(l.m.id, arr);
      }
      const tax = r2((subtotal * TAX) / 100);
      const cancelled = !live && chance(0.03);
      const status = live ?? (cancelled ? "CANCELLED" : "COMPLETED");
      orders.push({
        id: oid, orderNumber: nextNum(`order:${R}:${dk}`, "order"), sessionId: sid, outletId: O, restaurantId: R, tableId: table.id, customerId: cust?.id ?? null,
        status, roundNumber: rd, specialInstruction: chance(0.05) ? pick(NOTES) : null, subtotal, tax, total: r2(subtotal + tax), paymentMode: "COUNTER", createdAt: oAt, updatedAt: oAt,
      });
      const steps: [string | null, string, number][] = [[null, "NEW", 0]];
      if (status === "CANCELLED") steps.push(["NEW", "CANCELLED", 3]);
      else if (live === "ACCEPTED" || live === "PREPARING") steps.push(["NEW", live, 2]);
      else if (live === "READY") steps.push(["NEW", "ACCEPTED", 2], ["ACCEPTED", "READY", int(12, 25)]);
      else if (!live) steps.push(["NEW", "ACCEPTED", int(1, 4)], ["ACCEPTED", "READY", int(12, 30)], ["READY", "COMPLETED", int(35, 70)]);
      for (const [f, t, m] of steps) history.push({ orderId: oid, fromStatus: f as never, toStatus: t as never, changedBy: f ? U : null, changedAt: new Date(oAt.getTime() + m * 60_000) });
      kots.push({
        kotNumber: nextNum(`kot:${O}:${dk}`, "kot"), orderId: oid, outletId: O, tableLabel: table.label,
        items: lines.map((l) => ({ name: l.m.name, variant: l.variant?.name ?? null, qty: l.qty, addons: l.addons.map((a) => a.name), instruction: l.note ?? null, parts: null })),
        status: status === "COMPLETED" || status === "READY" || status === "CANCELLED" ? "COMPLETED" : live === "PREPARING" ? "PREPARING" : "PENDING", createdAt: oAt, updatedAt: oAt,
      });
      sOrders.push({ id: oid, subtotal, tax, total: r2(subtotal + tax), status, at: oAt });
      if (cust && status !== "CANCELLED") { cust.orders++; cust.spend += r2(subtotal + tax); cust.first ??= oAt; cust.last = oAt; }
    }
    if (!sOrders.length) return;
    const billable = sOrders.filter((o) => o.status !== "CANCELLED");
    const closed = live ? null : new Date(sOrders[sOrders.length - 1].at.getTime() + int(40, 80) * 60_000);
    sessions.push({ id: sid, tableId: table.id, outletId: O, restaurantId: R, customerId: cust?.id ?? null, status: live ? "ACTIVE" : "CLOSED", startedAt: started, closedAt: closed });
    if (live || !billable.length) return;
    const sub = r2(billable.reduce((s, o) => s + o.subtotal, 0));
    const discount = chance(0.08) ? r2(Math.round(sub * pick([0.05, 0.1]))) : 0;
    const taxAmount = r2(((sub - discount) * TAX) / 100);
    const total = r2(sub - discount + taxAmount);
    const inv: Prisma.InvoiceCreateManyInput = {
      id: randomUUID(), invoiceNumber: "", sessionId: sid, restaurantId: R, outletId: O, subtotal: sub, discount, taxLabel: rest.taxLabel, taxPercent: TAX, taxAmount, serviceCharge: 0, total,
      paymentStatus: "PAID", paymentMethod: pick(["CASH", "CASH", "UPI", "UPI", "UPI", "CARD"] as const), paidAt: closed!, restaurantName: rest.name, restaurantGst: rest.gstNumber,
      restaurantAddr: [rest.address, rest.city].filter(Boolean).join(", ") || null, tableLabel: table.label, customerName: cust?.name ?? null, customerPhone: cust?.phone ?? null,
      notes: discount ? "Regular customer discount" : null, createdBy: U, createdAt: closed!, updatedAt: closed!,
    };
    pendingInvoices.push({ inv, at: closed! });
    if (cust && total >= 50) {
      const d = dkey(offset);
      if (!cust.stampDays.has(d)) { cust.stampDays.add(d); cust.stampTimes.push({ at: closed!, invoiceId: inv.id! }); }
    }
  };

  // Pichhle 15 din — nashta (8–11), lunch (12–15:30), dinner (19–23)
  for (let off = -15; off <= -1; off++) {
    const dow = new Date(TODAY.getTime() + off * DAY).getUTCDay();
    const weekend = dow === 0 || dow === 6;
    const n = weekend ? int(85, 110) : int(55, 80);
    for (let i = 0; i < n; i++) {
      const slot = rnd();
      const min = slot < 0.12 ? int(8 * 60, 11 * 60) : slot < 0.45 ? int(12 * 60, 15 * 60 + 30) : int(19 * 60, 23 * 60);
      buildSession(off, min);
    }
  }
  // Abhi chalu tables (aaj) — kitchen board / billing test
  const nowMin = Math.floor((Date.now() + IST - TODAY.getTime()) / 60_000);
  for (const st of ["NEW", "NEW", "ACCEPTED", "PREPARING", "PREPARING", "READY", "READY", "READY"] as const) buildSession(0, Math.max(0, nowMin - int(5, 40)), st);
  // Ek table pe do session na hon — chalu wale alag tables pe
  const liveSessions = sessions.filter((s) => s.status === "ACTIVE");
  const freeTables = tables.filter((t) => !t.label.startsWith("P"));
  const existingActive = new Set((await db.diningSession.findMany({ where: { outletId: O, status: "ACTIVE" }, select: { tableId: true } })).map((s) => s.tableId));
  const pool = freeTables.filter((t) => !existingActive.has(t.id));
  liveSessions.forEach((s, i) => {
    const t = pool[i * 3 % pool.length];
    s.tableId = t.id;
    for (const o of orders) if (o.sessionId === s.id) o.tableId = t.id;
    for (const k of kots) if (orders.find((o) => o.id === k.orderId)?.sessionId === s.id) k.tableLabel = t.label;
  });

  pendingInvoices.sort((a, b) => a.at.getTime() - b.at.getTime());
  for (const p of pendingInvoices) { p.inv.invoiceNumber = `INV-${String(++invSeq).padStart(5, "0")}`; invoices.push(p.inv); }

  // ---- Purane customers (win-back) — 40–90 din pehle aaye the, ab nahi
  for (let i = 0; i < 45; i++) {
    const c = newCustomer();
    c.orders = int(2, 9); c.spend = c.orders * int(450, 1400); c.first = at(-int(120, 200), 20 * 60); c.last = at(-int(40, 90), 20 * 60);
  }

  const chunks = async <T,>(arr: T[], size: number, fn: (part: T[]) => Promise<unknown>) => { for (let i = 0; i < arr.length; i += size) await fn(arr.slice(i, i + size)); };
  await chunks(customers, 500, (p) => db.customer.createMany({ data: p.map((c) => ({ id: c.id, restaurantId: R, name: c.name, phone: c.phone, consentGiven: true, firstVisit: c.first ?? new Date(), lastVisit: c.last ?? new Date(), totalOrders: c.orders, totalSpend: r2(c.spend), createdAt: c.first ?? new Date() })) }));
  await chunks(sessions, 1000, (p) => db.diningSession.createMany({ data: p }));
  await chunks(orders, 1000, (p) => db.order.createMany({ data: p }));
  await chunks(items, 2000, (p) => db.orderItem.createMany({ data: p }));
  await chunks(addons, 2000, (p) => db.orderItemAddon.createMany({ data: p }));
  await chunks(history, 3000, (p) => db.orderStatusHistory.createMany({ data: p }));
  await chunks(kots, 1000, (p) => db.kOT.createMany({ data: p }));
  await chunks(invoices, 1000, (p) => db.invoice.createMany({ data: p }));
  console.log(`Customers ${customers.length}, sessions ${sessions.length}, orders ${orders.length}, items ${items.length}, bills ${invoices.length}`);

  const setCounter = (k: string, v: number) => db.counter.upsert({ where: { key: k }, create: { key: k, value: v }, update: { value: { set: v } } });
  await setCounter(`invoice:${R}`, invSeq);
  for (const [k, c] of dayCounters) {
    const field = k.startsWith("order:") ? c.order : c.kot;
    const prev = (await db.counter.findUnique({ where: { key: k } }))?.value ?? 0;
    // Aaj pehle se order bane hon toh number aage se (purane counter ke upar)
    if (k.endsWith(todayKey) && prev > 0) continue;
    await setCounter(k, Math.max(prev, field));
  }

  // ---- Loyalty: tiers + cards + stamps
  await db.loyaltyTier.createMany({ data: [
    { restaurantId: R, name: "Silver", minVisits: 5, discountPercent: 5, maxDiscount: 100 },
    { restaurantId: R, name: "Gold", minVisits: 10, discountPercent: 10, maxDiscount: 250 },
  ] });
  const cards: Prisma.LoyaltyCardCreateManyInput[] = [];
  const stamps: Prisma.LoyaltyStampCreateManyInput[] = [];
  for (const c of customers) {
    if (!c.stampTimes.length) continue;
    const id = randomUUID();
    const n = c.stampTimes.length;
    cards.push({ id, restaurantId: R, customerId: c.id, stamps: Math.min(n, 5), totalStamps: n, cycle: 1, lastStampAt: c.stampTimes[n - 1].at, createdAt: c.stampTimes[0].at });
    for (const s of c.stampTimes) stamps.push({ cardId: id, source: "AUTO", invoiceId: s.invoiceId, givenBy: U, createdAt: s.at });
  }
  await chunks(cards, 1000, (p) => db.loyaltyCard.createMany({ data: p, skipDuplicates: true }));
  await chunks(stamps, 2000, (p) => db.loyaltyStamp.createMany({ data: p }));
  console.log(`Loyalty cards ${cards.length}, stamps ${stamps.length}`);

  // ---- Offers
  await db.offer.createMany({ data: [
    { restaurantId: R, name: "Weekend Family Treat", discountType: "PERCENT", value: 10, maxDiscount: 300, scope: "ALL", days: [0, 6], minBill: 1000 },
    { restaurantId: R, name: "Dessert ₹30 off", discountType: "FLAT", value: 30, scope: "CATEGORY", categoryIds: [(await db.menuCategory.findFirstOrThrow({ where: { outletId: O, name: "Desserts" } })).id], startTime: "15:00", endTime: "18:00" },
  ] });

  // ---- Inventory: suppliers, stock, recipes, moves
  const suppliers = [
    { id: randomUUID(), restaurantId: R, name: "Saras Dairy", phone: "9829012345", notes: "Doodh, paneer, dahi — roz subah" },
    { id: randomUUID(), restaurantId: R, name: "Jaipur Sabzi Mandi", phone: "9414023456", notes: "Sabzi — har din" },
    { id: randomUUID(), restaurantId: R, name: "Agarwal Kirana Store", phone: "9928034567", notes: "Atta, chawal, dal, masale, tel" },
    { id: randomUUID(), restaurantId: R, name: "Fresh Chicken Point", phone: "9783045678", notes: "Chicken, ande" },
  ];
  await db.supplier.createMany({ data: suppliers });
  const STOCK: { name: string; unit: string; cat: string; cost: number; low: number; sup: number; buy: number; every: number }[] = [
    { name: "Paneer", unit: "kg", cat: "Dairy", cost: 380, low: 5, sup: 0, buy: 12, every: 2 },
    { name: "Milk", unit: "l", cat: "Dairy", cost: 62, low: 10, sup: 0, buy: 25, every: 1 },
    { name: "Curd", unit: "kg", cat: "Dairy", cost: 90, low: 4, sup: 0, buy: 8, every: 2 },
    { name: "Butter", unit: "kg", cat: "Dairy", cost: 520, low: 3, sup: 0, buy: 6, every: 3 },
    { name: "Cheese", unit: "kg", cat: "Dairy", cost: 480, low: 3, sup: 0, buy: 4, every: 4 },
    { name: "Atta", unit: "kg", cat: "Grocery", cost: 38, low: 25, sup: 2, buy: 60, every: 3 },
    { name: "Maida", unit: "kg", cat: "Grocery", cost: 36, low: 10, sup: 2, buy: 25, every: 4 },
    { name: "Basmati Rice", unit: "kg", cat: "Grocery", cost: 95, low: 10, sup: 2, buy: 25, every: 5 },
    { name: "Dosa Batter", unit: "kg", cat: "Grocery", cost: 60, low: 8, sup: 2, buy: 20, every: 2 },
    { name: "Toor Dal", unit: "kg", cat: "Grocery", cost: 140, low: 5, sup: 2, buy: 15, every: 6 },
    { name: "Urad Dal", unit: "kg", cat: "Grocery", cost: 130, low: 5, sup: 2, buy: 12, every: 6 },
    { name: "Cooking Oil", unit: "l", cat: "Grocery", cost: 150, low: 10, sup: 2, buy: 30, every: 4 },
    { name: "Onion", unit: "kg", cat: "Vegetables", cost: 35, low: 15, sup: 1, buy: 30, every: 2 },
    { name: "Tomato", unit: "kg", cat: "Vegetables", cost: 30, low: 10, sup: 1, buy: 25, every: 2 },
    { name: "Potato", unit: "kg", cat: "Vegetables", cost: 25, low: 10, sup: 1, buy: 30, every: 3 },
    { name: "Chicken", unit: "kg", cat: "Meat", cost: 240, low: 5, sup: 3, buy: 10, every: 2 },
    { name: "Eggs", unit: "pcs", cat: "Meat", cost: 6, low: 60, sup: 3, buy: 120, every: 4 },
    { name: "Tea Leaves", unit: "kg", cat: "Beverages", cost: 450, low: 1, sup: 2, buy: 2, every: 7 },
    { name: "Sugar", unit: "kg", cat: "Grocery", cost: 44, low: 5, sup: 2, buy: 15, every: 5 },
    { name: "Mango Pulp", unit: "kg", cat: "Beverages", cost: 160, low: 2, sup: 2, buy: 4, every: 6 },
  ];
  const stock = STOCK.map((s) => ({ ...s, id: randomUUID(), qty: 0 }));
  const S = (n: string) => stock.find((s) => s.name === n)!;
  const RECIPES: [string, [string, number][]][] = [
    ["Paneer Tikka", [["Paneer", 0.2], ["Curd", 0.05], ["Onion", 0.05]]], ["Chilli Paneer", [["Paneer", 0.18], ["Onion", 0.08], ["Cooking Oil", 0.03]]],
    ["Paneer Kala Sona", [["Paneer", 0.2], ["Tomato", 0.1], ["Butter", 0.02]]], ["Paneer Kurchan", [["Paneer", 0.2], ["Onion", 0.08]]],
    ["Paneer Makhani Pizza", [["Paneer", 0.1], ["Cheese", 0.08], ["Maida", 0.15]]], ["Margherita Pizza", [["Cheese", 0.1], ["Maida", 0.15], ["Tomato", 0.05]]],
    ["Farmhouse Pizza", [["Cheese", 0.1], ["Maida", 0.15], ["Onion", 0.05]]], ["Dal Makhani", [["Urad Dal", 0.08], ["Butter", 0.03], ["Milk", 0.05]]],
    ["Dal Tadka", [["Toor Dal", 0.08], ["Onion", 0.03]]], ["Dhaba Dal", [["Toor Dal", 0.08], ["Tomato", 0.05]]],
    ["Tandoori Roti", [["Atta", 0.06]]], ["Butter Tandoori Roti", [["Atta", 0.06], ["Butter", 0.005]]], ["Phulka", [["Atta", 0.04]]], ["Butter Phulka", [["Atta", 0.04], ["Butter", 0.005]]],
    ["Butter Naan", [["Maida", 0.1], ["Butter", 0.01]]], ["Garlic Naan", [["Maida", 0.1], ["Butter", 0.01]]], ["Laccha Paratha", [["Atta", 0.09], ["Butter", 0.01]]],
    ["Jeera Rice", [["Basmati Rice", 0.15]]], ["Steam Rice", [["Basmati Rice", 0.15]]], ["Veg Biryani", [["Basmati Rice", 0.18], ["Onion", 0.05]]],
    ["Masala Dosa", [["Dosa Batter", 0.2], ["Potato", 0.1]]], ["Plain Dosa", [["Dosa Batter", 0.2]]], ["Idli Sambar", [["Dosa Batter", 0.18], ["Toor Dal", 0.03]]],
    ["Chicken Tikka", [["Chicken", 0.25], ["Curd", 0.05]]], ["Tandoori Chicken", [["Chicken", 0.45], ["Curd", 0.06]]], ["Chilli Chicken", [["Chicken", 0.22], ["Onion", 0.06]]],
    ["Egg Pakoda", [["Eggs", 3], ["Cooking Oil", 0.04]]], ["Masala Chai", [["Milk", 0.1], ["Tea Leaves", 0.005], ["Sugar", 0.01]]],
    ["Cold Coffee", [["Milk", 0.25], ["Sugar", 0.02]]], ["Sweet Lassi", [["Curd", 0.25], ["Sugar", 0.03]]], ["Mango Shake", [["Milk", 0.2], ["Mango Pulp", 0.1]]],
    ["French Fries", [["Potato", 0.25], ["Cooking Oil", 0.05]]], ["Aloo Tikki Burger", [["Potato", 0.12], ["Maida", 0.08]]], ["Rajasthani Thali", [["Atta", 0.15], ["Toor Dal", 0.05], ["Basmati Rice", 0.1], ["Butter", 0.02]]],
  ];
  const recipeLines: Prisma.RecipeLineCreateManyInput[] = [];
  const recipeOf = new Map<string, [ReturnType<typeof S>, number][]>();
  for (const [dish, parts] of RECIPES) {
    for (const m of menu.filter((x) => x.name === dish)) {
      recipeOf.set(m.id, parts.map(([n, q]) => [S(n), q]));
      for (const [n, q] of parts) recipeLines.push({ menuItemId: m.id, stockItemId: S(n).id, qty: q });
    }
  }
  const cancelledIds = new Set(orders.filter((o) => o.status === "CANCELLED").map((o) => o.id));
  // Kharid asli bikri ke hisaab se — roz ki khapat × kitne din mein aata hai
  const usage = new Map<string, number>();
  for (const [menuId, list] of sold) {
    const parts = recipeOf.get(menuId);
    if (!parts) continue;
    for (const sale of list) if (!cancelledIds.has(sale.orderId)) for (const [st, q] of parts) usage.set(st.id, (usage.get(st.id) ?? 0) + q * sale.qty);
  }
  for (const st of stock) {
    const perDay = (usage.get(st.id) ?? 0) / 16;
    if (perDay <= 0) continue;
    const step = st.unit === "pcs" ? 1 : 10;
    st.buy = Math.max(1, Math.round(perDay * st.every * 1.08 * step) / step);
    st.low = Math.max(1, Math.round(perDay * 2 * step) / step);
  }
  const SHORT = ["Paneer", "Cheese", "Milk"]; // aakhri kharid nahi — low stock alert dikhe
  const moves: Prisma.StockMoveCreateManyInput[] = [];
  for (const s of stock) {
    s.qty = s.buy * 1.5;
    moves.push({ restaurantId: R, stockItemId: s.id, type: "OPENING", qty: s.qty, unitCost: s.cost, totalCost: r2(s.qty * s.cost), reason: "Opening stock", createdBy: U, createdAt: at(-16, 9 * 60) });
  }
  // Din-ba-din: subah kharid, phir bikri ke hisaab se ghata
  for (let off = -15; off <= 0; off++) {
    for (const s of stock) {
      if ((off + 15) % s.every === 0 && !(off === 0) && !(SHORT.includes(s.name) && off > -3)) {
        const q = s.buy;
        s.qty += q;
        moves.push({ restaurantId: R, stockItemId: s.id, type: "PURCHASE", qty: q, unitCost: s.cost, totalCost: r2(q * s.cost), supplierId: suppliers[s.sup].id, billNo: `B-${int(1000, 9999)}`, createdBy: U, createdAt: at(off, 8 * 60 + int(0, 60)) });
      }
    }
    const start = at(off, 0).getTime(), end = start + DAY;
    for (const [menuId, list] of sold) {
      const parts = recipeOf.get(menuId);
      if (!parts) continue;
      for (const sale of list) {
        if (sale.at.getTime() < start || sale.at.getTime() >= end) continue;
        if (cancelledIds.has(sale.orderId)) continue;
        for (const [s, q] of parts) {
          const use = r2(q * sale.qty);
          s.qty -= use;
          moves.push({ restaurantId: R, stockItemId: s.id, type: "SALE", qty: -use, orderId: sale.orderId, createdAt: sale.at });
        }
      }
    }
    if (off % 4 === 0) {
      const s = pick(stock.filter((x) => x.cat === "Vegetables" || x.cat === "Dairy"));
      const w = r2(Math.min(s.qty, s.buy * 0.08));
      if (w > 0) { s.qty -= w; moves.push({ restaurantId: R, stockItemId: s.id, type: "WASTAGE", qty: -w, reason: "Kharab ho gaya", createdBy: U, createdAt: at(off, 22 * 60) }); }
    }
  }
  // Minus mein na jaaye — ginti sudhaar
  for (const s of stock) {
    if (s.qty < 0) {
      const fix = r2(-s.qty + s.low * 0.4);
      s.qty += fix;
      moves.push({ restaurantId: R, stockItemId: s.id, type: "ADJUSTMENT", qty: fix, reason: "Stock count", createdBy: U, createdAt: at(0, 1) });
    }
  }
  await db.stockItem.createMany({ data: stock.map((s) => ({ id: s.id, restaurantId: R, name: s.name, unit: s.unit, category: s.cat, currentQty: r2(s.qty), lowStockLevel: s.low, avgCost: s.cost, supplierId: suppliers[s.sup].id })) });
  await db.recipeLine.createMany({ data: recipeLines, skipDuplicates: true });
  await chunks(moves, 3000, (p) => db.stockMove.createMany({ data: p }));
  await db.inventorySettings.upsert({ where: { restaurantId: R }, create: { restaurantId: R, autoDeduct: true, deductAt: "KITCHEN" }, update: { autoDeduct: true, deductAt: "KITCHEN" } });
  console.log(`Stock ${stock.length} (kam: ${stock.filter((s) => s.qty <= s.low).map((s) => s.name).join(", ")}), recipes ${recipeLines.length}, moves ${moves.length}`);

  // ---- Staff, shifts, attendance, salary
  const STAFF: [string, string, string, number, "MONTHLY" | "DAILY"][] = [
    ["Ramesh Saini", "Head Chef", "9829111001", 28000, "MONTHLY"], ["Mukesh Kumar", "Tandoor Chef", "9829111002", 18000, "MONTHLY"],
    ["Lakshmi Iyer", "South Indian Cook", "9829111003", 17000, "MONTHLY"], ["Sunil Meena", "Waiter", "9829111004", 12000, "MONTHLY"],
    ["Pankaj Yadav", "Waiter", "9829111005", 12000, "MONTHLY"], ["Rinku Sharma", "Cashier", "9829111006", 15000, "MONTHLY"],
    ["Govind", "Dishwasher", "9829111007", 450, "DAILY"],
  ];
  const created = await Promise.all(STAFF.map(([name, designation, phone, amt, type]) => db.staffMember.create({ data: { restaurantId: R, name, designation, phone, salaryAmount: amt, salaryType: type, joiningDate: at(-int(60, 400), 10 * 60) } })));
  const allStaff = await db.staffMember.findMany({ where: { restaurantId: R, isActive: true } });
  const morning = await db.shift.create({ data: { restaurantId: R, name: "Morning", startTime: "08:00", endTime: "16:00" } });
  const evening = await db.shift.create({ data: { restaurantId: R, name: "Evening", startTime: "15:00", endTime: "23:30" } });
  const att: Prisma.AttendanceCreateManyInput[] = [];
  const asg: Prisma.ShiftAssignmentCreateManyInput[] = [];
  for (const st of allStaff) {
    const off = int(1, 6); // hafte ki chhutti ka din
    for (let d = -15; d <= -1; d++) {
      const date = dkey(d);
      const dow = new Date(TODAY.getTime() + d * DAY).getUTCDay();
      const evening1 = st.name.length % 2 === 0;
      asg.push({ staffId: st.id, shiftId: evening1 ? evening.id : morning.id, date });
      const status = dow === off ? "WEEK_OFF" : chance(0.05) ? "ABSENT" : chance(0.05) ? "HALF_DAY" : chance(0.03) ? "LEAVE" : "PRESENT";
      const inMin = (evening1 ? 15 * 60 : 8 * 60) + int(-10, 25);
      att.push({ staffId: st.id, date, status, checkIn: status === "PRESENT" || status === "HALF_DAY" ? at(d, inMin) : null, checkOut: status === "PRESENT" ? at(d, inMin + 8 * 60 + int(0, 40)) : status === "HALF_DAY" ? at(d, inMin + 4 * 60) : null, markedBy: U });
    }
  }
  await db.attendance.createMany({ data: att, skipDuplicates: true });
  await db.shiftAssignment.createMany({ data: asg, skipDuplicates: true });
  await db.salaryAdjustment.createMany({ data: [
    { staffId: created[3].id, month: todayKey.slice(0, 7), type: "ADVANCE", amount: 2000, note: "Ghar ka kaam", createdBy: U },
    { staffId: created[0].id, month: todayKey.slice(0, 7), type: "BONUS", amount: 1500, note: "Navratri rush", createdBy: U },
  ] });
  const prevMonth = new Date(Date.UTC(TODAY.getUTCFullYear(), TODAY.getUTCMonth() - 1, 1)).toISOString().slice(0, 7);
  await db.salaryPayment.createMany({
    data: created.filter((s) => s.salaryType === "MONTHLY").map((s) => ({ staffId: s.id, month: prevMonth, payableDays: 30, earned: Number(s.salaryAmount), net: Number(s.salaryAmount), method: pick(["CASH", "UPI", "BANK"]), paidAt: at(-int(5, 9), 11 * 60), createdBy: U })),
    skipDuplicates: true,
  });
  console.log(`Staff ${allStaff.length}, attendance ${att.length}`);

  // ---- Table calls — chalu tables pe
  const liveTables = [...new Set(liveSessions.map((s) => s.tableId))];
  await db.tableCall.createMany({ data: liveTables.slice(0, 3).map((t, i) => ({ restaurantId: R, outletId: O, tableId: t, type: ["WATER", "WAITER", "BILL"][i] })) });
  console.log("Ho gaya.");
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => db.$disconnect());
