import { randomUUID } from "crypto";
import type { Prisma } from "@prisma/client";
import { DEMO_BUSINESS, seedStaff, setCounters, type Kit } from "./kit";
import { seedAreas, seedMenu, seedOffersAndLoyalty, seedOrders, type Menu } from "./food";

const MENU: Menu = [
  { cat: "Snacks", items: [
    { name: "French Fries", price: 120, best: true },
    { name: "Veg Sandwich", price: 110 },
    { name: "Cheese Maggi", price: 90, best: true },
    { name: "Chicken Nuggets", price: 180, food: "NON_VEG" },
  ] },
  { cat: "Drinks", items: [
    { name: "Masala Chai", price: 30, best: true },
    { name: "Cold Coffee", price: 120 },
    { name: "Soft Drink", price: 50 },
    { name: "Red Bull", price: 130 },
    { name: "Water Bottle", price: 20 },
  ] },
];

// Rate ke teeno tareeke dikhen: per minute (poori table), per frame, per player timer
const TABLES = [
  { label: "Snooker 1", kind: "SNOOKER", mode: "TABLE", perHour: 300, frame: null },
  { label: "Snooker 2", kind: "SNOOKER", mode: "TABLE", perHour: 300, frame: null },
  { label: "Snooker 3", kind: "SNOOKER", mode: "FRAME", perHour: 0, frame: 120 },
  { label: "Pool 1", kind: "POOL", mode: "FRAME", perHour: 0, frame: 80 },
  { label: "Pool 2", kind: "POOL", mode: "PLAYER", perHour: 200, frame: null },
  { label: "Pool 3", kind: "POOL", mode: "PLAYER", perHour: 200, frame: null },
];

export async function seedBilliard(k: Kit) {
  const { tx, O, U } = k;
  const items = await seedMenu(k, MENU);
  const seats = await seedAreas(k, [["Canteen", "C", 5]]);
  const { customers } = await seedOrders(k, {
    items, seats, business: DEMO_BUSINESS.BILLIARD.name, taxPercent: 0, perDay: [6, 10], openAt: 12 * 60, closeAt: 23 * 60, regulars: 30, live: ["NEW", "PREPARING"],
  });
  await seedOffersAndLoyalty(k, customers, items.find((d) => d.name === "Masala Chai")!);
  await seedStaff(k, [["Asif Khan", "Manager", 20000], ["Deepak Saini", "Table Marker", 13000], ["Ravi Kumar", "Canteen", 11000]]);

  const area = randomUUID();
  await tx.diningArea.create({ data: { id: area, outletId: O, name: "Game Hall", sortOrder: 0 } });
  const tables = TABLES.map((t) => ({ ...t, id: randomUUID() }));
  await tx.table.createMany({
    data: tables.map((t) => ({ id: t.id, outletId: O, diningAreaId: area, label: t.label, gameKind: t.kind, gameMode: t.mode, gameRatePerHour: t.mode === "FRAME" ? null : t.perHour, gameFrameRate: t.frame, gameBasePlayers: 2, gameExtraRate: t.mode === "PLAYER" ? 40 : 0 })),
  });

  const games: Prisma.GameSessionCreateManyInput[] = [];
  const players: Prisma.GamePlayerCreateManyInput[] = [];
  const pays: Prisma.GamePaymentCreateManyInput[] = [];
  const counters = new Map<string, number>();
  const regulars = Array.from({ length: 24 }, () => k.person());

  const game = (t: (typeof tables)[number], day: number, start: number, minutes: number | null) => {
    const id = randomUUID();
    const startedAt = k.at(day, start);
    const ck = `game:${O}:${k.key(day)}`;
    const number = (counters.get(ck) ?? 0) + 1;
    counters.set(ck, number);
    const endedAt = minutes === null ? null : new Date(startedAt.getTime() + minutes * 60_000);
    games.push({
      id, outletId: O, tableId: t.id, number, status: endedAt ? "CLOSED" : "RUNNING", mode: t.mode, frameRate: t.frame, ratePerHour: t.perHour, basePlayers: 2, extraRate: t.mode === "PLAYER" ? 40 : 0,
      startedAt, endedAt, createdAt: startedAt, startedVia: k.chance(0.3) ? "QR" : "STAFF",
    });
    const a = k.pick(regulars);
    const b = k.pick(regulars.filter((x) => x !== a));
    // Do player — dono poora game khele, isliye har ek ka aadha
    const total = minutes === null ? 0 : t.mode === "FRAME" ? t.frame! : Math.round(((t.perHour / 60) * minutes) / 2) * 2;
    const loser = k.pick([a, b]);
    const credit = minutes !== null && k.chance(0.015);
    const payId = randomUUID();
    if (endedAt) {
      pays.push({
        id: payId, sessionId: id, outletId: O, kind: "FULL", playAmount: total, amount: total, method: credit ? "CREDIT" : k.pick(["CASH", "UPI", "UPI"]), status: credit ? "UNPAID" : "PAID",
        payerName: credit || t.mode !== "PLAYER" ? loser : null, confirmedById: credit ? null : U, paidAt: credit ? null : endedAt, createdAt: endedAt,
      });
    }
    [a, b].forEach((name, i) =>
      players.push({ sessionId: id, name, joinedAt: startedAt, createdAt: new Date(startedAt.getTime() + i), leftAt: endedAt, minutes, amount: endedAt ? total / 2 : null, paymentId: endedAt ? payId : null })
    );
  };

  for (let day = -14; day <= 0; day++) {
    for (const t of tables) {
      let m = 12 * 60 + k.int(0, 90);
      const until = day === 0 ? k.nowMin - 70 : 22 * 60 + 30;
      while (m < until) {
        const len = k.int(25, 65);
        game(t, day, m, len);
        m += len + k.int(20, 120);
      }
    }
  }
  // Abhi chalte game — timer live dikhe
  game(tables[0], 0, k.nowMin - 34, null);
  game(tables[3], 0, k.nowMin - 12, null);
  game(tables[4], 0, k.nowMin - 21, null);

  await tx.gameSession.createMany({ data: games });
  await tx.gamePayment.createMany({ data: pays });
  await tx.gamePlayer.createMany({ data: players });
  await setCounters(tx, counters);
}
