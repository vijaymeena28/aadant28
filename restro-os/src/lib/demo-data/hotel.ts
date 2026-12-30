import { randomUUID } from "crypto";
import type { Prisma } from "@prisma/client";
import { r2, seedStaff, setCounters, token, type Kit } from "./kit";
import { seedMenu, type Menu } from "./food";

const TYPES = [
  { name: "Standard", baseRate: 1500, weekendRate: 1800, extraBedRate: 400, maxAdults: 2, floor: 1, amenities: ["AC", "TV", "WiFi"] },
  { name: "Deluxe", baseRate: 2400, weekendRate: 2800, extraBedRate: 500, maxAdults: 3, floor: 2, amenities: ["AC", "TV", "WiFi", "Mini fridge"] },
  { name: "Suite", baseRate: 4500, weekendRate: 5200, extraBedRate: 800, maxAdults: 4, floor: 3, amenities: ["AC", "Smart TV", "WiFi", "Living room", "Bathtub"] },
];
const MENU: Menu = [
  { cat: "Breakfast", items: [{ name: "Aloo Paratha", price: 160, best: true }, { name: "Masala Omelette", price: 140, food: "EGG" }, { name: "Poha", price: 110 }] },
  { cat: "Meals", items: [{ name: "Veg Thali", price: 320, best: true }, { name: "Paneer Butter Masala", price: 300 }, { name: "Chicken Biryani", price: 360, food: "NON_VEG" }] },
  { cat: "Beverages", items: [{ name: "Masala Chai", price: 50, best: true }, { name: "Cold Coffee", price: 140 }] },
];
const PAY = ["CASH", "UPI", "UPI", "CARD"] as const;

export async function seedHotel(k: Kit) {
  const { tx, R, O, U } = k;
  const own = { restaurantId: R, outletId: O };
  const types = TYPES.map(({ floor, ...t }, i) => ({ row: { ...t, id: randomUUID(), ...own, cpRate: 250, mapRate: 600, sortOrder: i + 1 }, floor }));
  await tx.roomType.createMany({ data: types.map((t) => t.row) });
  const rooms = types.flatMap((t) => Array.from({ length: t.floor === 3 ? 4 : 8 }, (_, n) => ({ id: randomUUID(), number: `${t.floor}${String(n + 1).padStart(2, "0")}`, t })));
  await tx.room.createMany({ data: rooms.map((r) => ({ id: r.id, ...own, roomTypeId: r.t.row.id, number: r.number, floor: String(r.t.floor), qrToken: token(9) })) });

  const guests: Prisma.GuestCreateManyInput[] = [];
  const bookings: (Prisma.BookingCreateManyInput & { createdAt: Date })[] = [];
  const charges: Prisma.BookingChargeCreateManyInput[] = [];
  const payments: Prisma.BookingPaymentCreateManyInput[] = [];
  const inHouse: { bookingId: string; roomId: string }[] = [];
  const status = new Map<string, "OCCUPIED" | "CLEANING" | "MAINTENANCE">();
  const broken = rooms[6];
  status.set(broken.id, "MAINTENANCE");

  const book = (room: (typeof rooms)[number], from: number, to: number, forced?: "CANCELLED" | "NO_SHOW") => {
    const id = randomUUID();
    const guest = { id: randomUUID(), restaurantId: R, name: k.person(), phone: k.phone(), address: k.pick(["Jaipur", "Delhi", "Mumbai", "Udaipur", "Pune"]), idType: "AADHAAR", idNumber: "XXXX XXXX 1234" };
    guests.push(guest);
    const t = room.t.row;
    const nightRates = Array.from({ length: to - from }, (_, i) => ({ date: k.key(from + i), rate: [5, 6].includes(k.weekday(from + i)) ? t.weekendRate : t.baseRate }));
    const roomCharges = nightRates.reduce((s, n) => s + n.rate, 0);
    const taxAmount = r2(roomCharges * 0.05);
    // Aaj aane wale: kuch aa chuke, kuch abhi aane hain. Aaj jaane wale: subah 11 ke baad nikal chuke
    const st = forced ?? (to < 0 || (to === 0 && k.nowMin > 11 * 60) ? "CHECKED_OUT" : from < 0 ? "CHECKED_IN" : from === 0 && k.nowMin > 14 * 60 && k.chance(0.5) ? "CHECKED_IN" : "RESERVED");
    const createdAt = k.at(Math.min(from, 0) - k.int(1, 8), k.int(600, 1200));
    const stayed = st === "CHECKED_IN" || st === "CHECKED_OUT";
    const extra = stayed && k.chance(0.4) ? k.int(2, 9) * 100 : 0;
    const total = r2(roomCharges + taxAmount + extra);
    const checkedInAt = from === 0 ? new Date(Date.now() - 45 * 60_000) : k.at(from, k.int(12 * 60, 17 * 60));
    const checkedOutAt = k.at(to, k.int(8 * 60, 10 * 60 + 50));
    if (extra) charges.push({ bookingId: id, description: k.pick(["Room service", "Laundry", "Airport pickup"]), amount: extra, createdById: U, createdAt: new Date(Math.min(Date.now(), checkedInAt.getTime() + 3 * 3_600_000)) });
    const advance = !forced && k.chance(0.5) ? Math.round((total * 0.3) / 100) * 100 : 0;
    if (advance) payments.push({ bookingId: id, amount: advance, method: k.pick(PAY), note: "Advance", createdById: U, createdAt });
    if (st === "CHECKED_OUT") payments.push({ bookingId: id, amount: r2(total - advance), method: k.pick(PAY), createdById: U, createdAt: checkedOutAt });
    bookings.push({
      id, ...own, bookingNumber: "", guestId: guest.id, roomId: room.id, roomTypeId: t.id, status: st, source: k.pick(["WALK_IN", "PHONE", "ONLINE", "AGENT"]), checkIn: k.date(from), checkOut: k.date(to),
      adults: k.int(1, 2), ratePerNight: nightRates[0].rate, extraBedRate: t.extraBedRate, nightRates, publicToken: token(), createdById: U, createdAt,
      ...(stayed ? { checkedInAt } : {}),
      ...(st === "CHECKED_OUT" ? { checkedOutAt, roomCharges, extraCharges: extra, taxPercent: 5, taxAmount, total } : {}),
      ...(st === "CANCELLED" ? { cancelledAt: new Date(createdAt.getTime() + 3_600_000), cancelReason: "Plan changed" } : {}),
    });
    if (st === "CHECKED_IN") {
      status.set(room.id, "OCCUPIED");
      inHouse.push({ bookingId: id, roomId: room.id });
    } else if (st === "CHECKED_OUT" && to === 0 && !status.has(room.id)) status.set(room.id, "CLEANING");
  };

  for (const room of rooms) {
    if (room === broken) continue;
    let d = -14 + k.int(0, 2);
    while (d < 12) {
      const nights = k.pick([1, 1, 2, 2, 3]);
      book(room, d, d + nights);
      d += nights + k.pick([0, 0, 1, 2, 3]);
    }
  }
  for (let i = 0; i < 5; i++) {
    const from = k.int(-8, 8);
    book(k.pick(rooms), from, from + 1, from < 0 && i % 2 ? "NO_SHOW" : "CANCELLED");
  }

  bookings.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime()).forEach((b, i) => (b.bookingNumber = `BK-${String(i + 1).padStart(4, "0")}`));
  const billed = bookings.filter((b) => b.status === "CHECKED_OUT").sort((a, b) => (a.checkedOutAt as Date).getTime() - (b.checkedOutAt as Date).getTime());
  billed.forEach((b, i) => (b.billNumber = `HB-${String(i + 1).padStart(4, "0")}`));
  await tx.guest.createMany({ data: guests });
  await tx.booking.createMany({ data: bookings });
  await tx.bookingCharge.createMany({ data: charges });
  await tx.bookingPayment.createMany({ data: payments });
  for (const s of ["OCCUPIED", "CLEANING", "MAINTENANCE"] as const) {
    await tx.room.updateMany({ where: { id: { in: [...status].filter(([, v]) => v === s).map(([id]) => id) } }, data: { status: s, statusUpdatedAt: new Date() } });
  }

  const items = await seedMenu(k, MENU);
  const stock = [["Towel", "pcs", 90, 20], ["Water bottle", "bottle", 18, 30], ["Toothbrush kit", "pcs", 120, 30], ["Soap", "pcs", 160, 40]].map(([name, unit, quantity, lowAt]) => ({ id: randomUUID(), ...own, name: String(name), unit: String(unit), quantity: Number(quantity), lowAt: Number(lowAt) }));
  await tx.hotelStock.createMany({ data: stock });
  await tx.hotelStockMove.createMany({ data: stock.map((s) => ({ stockId: s.id, change: s.quantity, reason: "IN", note: "Opening stock", createdById: U, createdAt: k.at(-10, 600) })) });
  const free = stock.map((s, i) => ({ id: randomUUID(), ...own, kind: "FREE" as const, name: s.name, stockId: s.id, sortOrder: i + 1 }));
  await tx.serviceItem.createMany({ data: free });
  await tx.guestInfo.create({ data: { outletId: O, wifiName: "Demo_Guest", wifiPassword: "demo2026", infoText: "Breakfast: 7:30 – 10:30 am\nCheck-out: 11 am\nNo smoking in rooms", emergency: [{ label: "Police", phone: "112" }, { label: "Ambulance", phone: "108" }] } });
  await tx.bookingQr.create({ data: { ...own, label: "Reception", token: token(9) } });

  const ago = (m: number) => new Date(Date.now() - m * 60_000);
  const chai = items.find((d) => d.name === "Masala Chai")!;
  const asks: Omit<Prisma.ServiceRequestCreateManyInput, "restaurantId" | "outletId" | "roomId" | "bookingId">[] = [
    { kind: "ITEMS", items: [{ itemId: free[0].id, name: free[0].name, qty: 2, price: 0 }], createdAt: ago(6) },
    { kind: "ORDER", items: [{ itemId: chai.id, name: chai.name, qty: 2, price: chai.price }], total: chai.price * 2, createdAt: ago(11) },
    { kind: "STAFF", staffType: "CLEAN_ROOM", createdAt: ago(20) },
    { kind: "FEEDBACK", message: "Very clean room, polite staff", rating: 5, createdAt: ago(90) },
  ];
  await tx.serviceRequest.createMany({ data: asks.slice(0, inHouse.length).map((a, i) => ({ ...a, ...own, ...inHouse[i] })) });

  const suite = types[2].row;
  await tx.bookingRequest.createMany({
    data: [1, 2].map((i) => ({
      ...own, token: token(), roomTypeId: i === 1 ? suite.id : types[1].row.id, checkIn: k.date(13 + i), checkOut: k.date(15 + i), adults: 2, guestName: k.person(), guestPhone: k.phone(), idType: "AADHAAR", idNumber: "XXXX XXXX 5678",
      qrLabel: "Reception", estimate: r2((i === 1 ? suite.baseRate : types[1].row.baseRate) * 2 * 1.05), createdAt: ago(i * 25),
    })),
  });
  await tx.maintenanceTicket.createMany({
    data: [
      { ...own, ticketNumber: "TK-0001", roomId: broken.id, title: "AC not cooling", priority: "URGENT", status: "IN_PROGRESS", blocksRoom: true, createdById: U, createdAt: k.at(-1, 700) },
      { ...own, ticketNumber: "TK-0002", place: "Lobby", title: "Light flickering", priority: "LOW", createdById: U, createdAt: k.at(-2, 900) },
    ],
  });
  await tx.lostItem.create({ data: { ...own, itemNumber: "LF-0001", roomId: rooms[2].id, description: "Black phone charger", storedAt: "Reception locker", foundById: U } });
  await tx.guestFeedback.createMany({
    data: billed.slice(-4).map((b, i) => ({ ...own, source: "HOTEL", bookingId: b.id, rating: [5, 4, 3, 5][i], comment: ["Lovely stay", "Good location", "Hot water was slow", "Will come again"][i], createdAt: b.checkedOutAt as Date })),
  });
  await seedStaff(k, [["Anita Sharma", "Front Desk", 18000], ["Rakesh Meena", "Housekeeping", 12000], ["Salim Khan", "Housekeeping", 12000], ["Dinesh Yadav", "Maintenance", 14000]]);
  await setCounters(tx, new Map([[`booking:${O}`, bookings.length], [`hotelbill:${O}`, billed.length], [`ticket:${O}`, 2], [`lost:${O}`, 1]]));
}
