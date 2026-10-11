// Test hotel ka demo data — test@cafora28.com ke hotel (Nexa) mein 10 room types, 10 floor × 20 room, ±15 din ki bookings.
// Chalao: DATABASE_URL="<db>" npx tsx scripts/seed-test-hotel.ts   (dobara chalao toh ruk jaata hai — data pehle se hai)
import { randomUUID, randomBytes } from "crypto";
import { PrismaClient, Prisma } from "@prisma/client";

const db = new PrismaClient();
const TEST_EMAIL = "test@cafora28.com";
const SKIP_ROOMS = new Set(["101"]); // owner ki apni test booking wala room — chhedna nahi
const DAY = 86_400_000;
const IST = 5.5 * 3600_000;

// Har baar same data (seeded random)
let seed = 28;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const pick = <T,>(a: readonly T[]) => a[Math.floor(rnd() * a.length)];
const int = (lo: number, hi: number) => lo + Math.floor(rnd() * (hi - lo + 1));
const chance = (p: number) => rnd() < p;
const money = (v: number) => Math.round(v * 100) / 100;

const todayKey = new Date(Date.now() + IST).toISOString().slice(0, 10);
const TODAY = new Date(`${todayKey}T00:00:00Z`);
const day = (offset: number) => new Date(TODAY.getTime() + offset * DAY);
const key = (d: Date) => d.toISOString().slice(0, 10);
// IST ka samay us din pe (DB mein UTC)
const at = (d: Date, hh: number, mm = 0) => new Date(d.getTime() + hh * 3600_000 + mm * 60_000 - IST);

const TYPES = [
  { name: "Standard", baseRate: 1500, weekendRate: 1800, maxAdults: 2, maxChildren: 1, extraBedRate: 400, amenities: ["AC", "TV", "WiFi"] },
  { name: "Deluxe", baseRate: 2200, weekendRate: 2600, maxAdults: 2, maxChildren: 1, extraBedRate: 500, amenities: ["AC", "TV", "WiFi", "Mini fridge"] },
  { name: "Super Deluxe", baseRate: 3000, weekendRate: 3500, maxAdults: 3, maxChildren: 1, extraBedRate: 600, amenities: ["AC", "TV", "WiFi", "Mini fridge", "Tea maker"] },
  { name: "Family Room", baseRate: 3800, weekendRate: 4400, maxAdults: 4, maxChildren: 2, extraBedRate: 700, amenities: ["AC", "TV", "WiFi", "Sofa", "2 beds"] },
  { name: "Premium", baseRate: 4500, weekendRate: 5200, maxAdults: 2, maxChildren: 1, extraBedRate: 800, amenities: ["AC", "Smart TV", "WiFi", "Bathtub", "City view"] },
  { name: "Executive", baseRate: 6000, weekendRate: 7000, maxAdults: 2, maxChildren: 1, extraBedRate: 1000, amenities: ["AC", "Smart TV", "WiFi", "Work desk", "Lounge access"] },
  { name: "Suite", baseRate: 9000, weekendRate: 10500, maxAdults: 3, maxChildren: 2, extraBedRate: 1200, amenities: ["AC", "Smart TV", "WiFi", "Living room", "Bathtub", "Breakfast"] },
  { name: "Presidential Suite", baseRate: 15000, weekendRate: 18000, maxAdults: 4, maxChildren: 2, extraBedRate: 1500, amenities: ["AC", "Smart TV", "WiFi", "Living room", "Jacuzzi", "Butler", "Breakfast"] },
];

const FIRST = ["Rahul", "Priya", "Amit", "Neha", "Vikas", "Pooja", "Rohit", "Anjali", "Suresh", "Kavita", "Arjun", "Sneha", "Manish", "Ritu", "Deepak", "Meena", "Sanjay", "Nisha", "Karan", "Divya", "Ajay", "Swati", "Rakesh", "Komal", "Vijay", "Shalini", "Nitin", "Payal", "Gaurav", "Simran", "Harish", "Jyoti", "Mohit", "Aarti", "Prakash", "Rekha", "Ankit", "Sonal", "Yogesh", "Tanvi"];
const LAST = ["Sharma", "Verma", "Gupta", "Meena", "Singh", "Agarwal", "Jain", "Patel", "Yadav", "Choudhary", "Mehta", "Rathore", "Saini", "Joshi", "Kumar", "Bansal", "Mishra", "Shekhawat", "Khandelwal", "Reddy"];
const CITIES = ["Jaipur", "Delhi", "Mumbai", "Ahmedabad", "Udaipur", "Indore", "Pune", "Lucknow", "Kota", "Bengaluru", "Chandigarh", "Surat"];
const ID_TYPES = ["AADHAAR", "AADHAAR", "AADHAAR", "DL", "VOTER", "PASSPORT"];
const SOURCES = ["WALK_IN", "PHONE", "PHONE", "ONLINE", "ONLINE", "ONLINE", "AGENT", "QR", "OTHER"];
const PAY = ["CASH", "UPI", "UPI", "UPI", "CARD", "ONLINE"] as const;
const EXTRAS = [
  { d: "Room service — dinner", lo: 350, hi: 1400 },
  { d: "Laundry", lo: 150, hi: 600 },
  { d: "Breakfast", lo: 250, hi: 700 },
  { d: "Airport pickup", lo: 800, hi: 1500 },
  { d: "Mini bar", lo: 200, hi: 900 },
];
const FOREIGN = [
  { name: "John Miller", nationality: "United Kingdom", passportNo: "GB5521873", visaNo: "VX88213", arrivedFrom: "London" },
  { name: "Emma Schulz", nationality: "Germany", passportNo: "C4KJ8821L", visaNo: "VX77102", arrivedFrom: "Frankfurt" },
  { name: "Lucas Martin", nationality: "France", passportNo: "19FR77231", visaNo: "VX66512", arrivedFrom: "Paris" },
  { name: "Olivia Brown", nationality: "United States", passportNo: "561234987", visaNo: "VX99001", arrivedFrom: "New York" },
];

async function main() {
  const user = await db.user.findUnique({ where: { email: TEST_EMAIL } });
  if (!user) throw new Error("Test account nahi mila");
  const ru = await db.restaurantUser.findFirst({ where: { userId: user.id, restaurant: { businessType: "HOTEL" } }, include: { restaurant: true } });
  if (!ru) throw new Error("Test account ka hotel nahi mila");
  const hotel = ru.restaurant;
  const outlet = await db.outlet.findFirstOrThrow({ where: { restaurantId: hotel.id }, orderBy: { createdAt: "asc" } });
  if (await db.roomType.findFirst({ where: { outletId: outlet.id, name: "Presidential Suite" } })) {
    console.log("Demo data pehle se hai — kuch nahi kiya.");
    return;
  }
  console.log(`Hotel: ${hotel.name} / ${outlet.name} · aaj ${todayKey}`);
  const R = hotel.id, O = outlet.id, U = user.id;

  // Hotel settings — GST report test ke liye GST on
  await db.restaurant.update({
    where: { id: R },
    data: { roomGstEnabled: true, gstNumber: hotel.gstNumber ?? "08ABCDE1234F1Z5", address: hotel.address ?? "MI Road", city: hotel.city ?? "Jaipur" },
  });

  // ---- Room types: purane 2 (ac, non ac) + 8 naye = 10
  const old = await db.roomType.findMany({ where: { outletId: O }, orderBy: { baseRate: "asc" } });
  for (const t of old) await db.roomType.update({ where: { id: t.id }, data: { weekendRate: Number(t.baseRate) + 200, amenities: t.amenities.length ? undefined : ["TV", "WiFi"] } });
  const typeByName = new Map<string, { id: string; baseRate: number; weekendRate: number; extraBedRate: number }>();
  for (const t of old) typeByName.set(t.name, { id: t.id, baseRate: Number(t.baseRate), weekendRate: Number(t.baseRate) + 200, extraBedRate: Number(t.extraBedRate) });
  for (const [i, t] of TYPES.entries()) {
    const created = await db.roomType.create({ data: { ...t, restaurantId: R, outletId: O, sortOrder: old.length + i + 1, description: `${t.name} room` } });
    typeByName.set(t.name, { id: created.id, baseRate: t.baseRate, weekendRate: t.weekendRate, extraBedRate: t.extraBedRate });
  }
  const nonAc = old.find((t) => /non/i.test(t.name))?.name ?? old[0].name;
  const ac = old.find((t) => !/non/i.test(t.name))?.name ?? old[old.length - 1].name;
  const typeFor = (floor: number, n: number) =>
    floor === 1 ? (n <= 10 ? nonAc : ac)
    : floor <= 3 ? "Standard"
    : floor <= 5 ? "Deluxe"
    : floor === 6 ? "Super Deluxe"
    : floor === 7 ? "Family Room"
    : floor === 8 ? "Premium"
    : floor === 9 ? "Executive"
    : n <= 16 ? "Suite" : "Presidential Suite";

  // Dussehra pe khaas rate (rate calendar test)
  const festival = day(9);
  await db.rateOverride.createMany({
    data: [...typeByName.values()].map((t) => ({ outletId: O, roomTypeId: t.id, date: festival, rate: Math.round(t.baseRate * 1.3), label: "Dussehra" })),
    skipDuplicates: true,
  });

  // ---- Rooms: 10 floor × 20
  const existing = await db.room.findMany({ where: { outletId: O } });
  const rooms: { id: string; number: string; floor: number; typeName: string }[] = [];
  const newRooms: Prisma.RoomCreateManyInput[] = [];
  for (let f = 1; f <= 10; f++) {
    for (let n = 1; n <= 20; n++) {
      const number = `${f}${String(n).padStart(2, "0")}`;
      const ex = existing.find((r) => r.number === number);
      const typeName = ex ? (old.find((t) => t.id === ex.roomTypeId)?.name ?? typeFor(f, n)) : typeFor(f, n);
      if (ex) {
        rooms.push({ id: ex.id, number, floor: f, typeName });
        continue;
      }
      const id = randomUUID();
      newRooms.push({ id, restaurantId: R, outletId: O, roomTypeId: typeByName.get(typeName)!.id, number, floor: String(f), qrToken: randomBytes(9).toString("base64url") });
      rooms.push({ id, number, floor: f, typeName });
    }
  }
  await db.room.createMany({ data: newRooms });
  console.log(`Rooms: ${newRooms.length} naye (kul ${rooms.length})`);

  // ---- Guests
  const guests: Prisma.GuestCreateManyInput[] = [];
  const usedPhones = new Set((await db.guest.findMany({ where: { restaurantId: R }, select: { phone: true } })).map((g) => g.phone));
  const newGuest = (foreign?: (typeof FOREIGN)[number]) => {
    let phone = "";
    do phone = `9${int(100000000, 999999999)}`; while (usedPhones.has(phone));
    usedPhones.add(phone);
    const first = pick(FIRST), last = pick(LAST);
    const g: Prisma.GuestCreateManyInput = foreign
      ? {
          id: randomUUID(), restaurantId: R, name: foreign.name, phone, email: `${foreign.name.split(" ")[0].toLowerCase()}@example.com`,
          idType: "PASSPORT", idNumber: foreign.passportNo, address: foreign.arrivedFrom,
          foreignInfo: { nationality: foreign.nationality, passportNo: foreign.passportNo, passportIssue: "2021-03-10", passportExpiry: "2031-03-09", visaNo: foreign.visaNo, visaType: "Tourist", visaExpiry: "2027-01-31", arrivedInIndia: key(day(-20)), arrivedFrom: foreign.arrivedFrom, nextDestination: "Udaipur", purpose: "Tourism" },
        }
      : {
          id: randomUUID(), restaurantId: R, name: `${first} ${last}`, phone, email: chance(0.4) ? `${first.toLowerCase()}.${last.toLowerCase()}@example.com` : null,
          address: pick(CITIES), idType: pick(ID_TYPES), idNumber: String(int(100000000000, 999999999999)),
        };
    guests.push(g);
    return g;
  };
  const regulars = Array.from({ length: 25 }, () => newGuest()); // baar baar aane wale
  const guestFor = () => (chance(0.15) ? pick(regulars) : newGuest());

  // ---- Bookings
  const START = -15, END = 15; // aaj se 15 din pehle → 15 din baad
  const busy = new Map<string, Set<number>>(rooms.map((r) => [r.id, new Set<number>()]));
  const isFree = (roomId: string, from: number, to: number) => {
    const s = busy.get(roomId)!;
    for (let i = from; i < to; i++) if (s.has(i)) return false;
    return true;
  };
  const block = (roomId: string, from: number, to: number) => { for (let i = from; i < to; i++) busy.get(roomId)!.add(i); };

  const maintenance = rooms.filter((r) => ["315", "512", "718", "906"].includes(r.number));
  for (const m of maintenance) block(m.id, -2, 4); // aaj ke aas paas band
  for (const r of rooms) if (SKIP_ROOMS.has(r.number)) block(r.id, START - 5, END + 5);

  type Plan = { room: (typeof rooms)[number]; from: number; to: number; groupId?: string; forceStatus?: "CANCELLED" | "NO_SHOW" };
  const plans: Plan[] = [];

  // Company group — floor 8 ke 8 room, 7 din baad 3 raat
  const groupId = randomUUID();
  const groupRooms = rooms.filter((r) => r.floor === 8 && !SKIP_ROOMS.has(r.number)).slice(0, 8);
  for (const r of groupRooms) { block(r.id, 7, 10); plans.push({ room: r, from: 7, to: 10, groupId }); }

  // Har room — beech beech mein khaali din, 1–4 raat ki stay (~70% bhara)
  for (const r of rooms) {
    if (SKIP_ROOMS.has(r.number)) continue;
    let d = START - int(0, 3);
    while (d < END) {
      d += chance(0.55) ? 0 : int(1, 3);
      const nights = pick([1, 1, 2, 2, 2, 3, 3, 4, 5]);
      if (d + nights > END + 2) break;
      if (isFree(r.id, d, d + nights)) { block(r.id, d, d + nights); plans.push({ room: r, from: d, to: d + nights }); }
      d += nights;
    }
  }
  // Kuch cancel / no-show (room gherte nahi — upar wale ke saath overlap chalega)
  for (let i = 0; i < 45; i++) {
    const r = pick(rooms.filter((x) => !SKIP_ROOMS.has(x.number)));
    const from = int(START, END - 2);
    plans.push({ room: r, from, to: from + int(1, 3), forceStatus: from < 0 && chance(0.4) ? "NO_SHOW" : "CANCELLED" });
  }

  const holidayKey = key(festival);
  const weekendDays = new Set(hotel.weekendDays?.length ? hotel.weekendDays : [5, 6]);
  const bookings: Prisma.BookingCreateManyInput[] = [];
  const charges: Prisma.BookingChargeCreateManyInput[] = [];
  const payments: Prisma.BookingPaymentCreateManyInput[] = [];
  const inHouse: { bookingId: string; roomId: string; room: string }[] = [];
  const cleaningRooms = new Set<string>();
  const occupiedRooms = new Set<string>();

  for (const p of plans) {
    const t = typeByName.get(p.room.typeName)!;
    const checkIn = day(p.from), checkOut = day(p.to);
    const nightRates: { date: string; rate: number }[] = [];
    for (let i = p.from; i < p.to; i++) {
      const dd = day(i);
      const k = key(dd);
      nightRates.push({ date: k, rate: k === holidayKey ? Math.round(t.baseRate * 1.3) : weekendDays.has(dd.getUTCDay()) ? t.weekendRate : t.baseRate });
    }
    const nights = p.to - p.from;
    const extraBeds = chance(0.08) ? 1 : 0;
    const roomCharges = money(nightRates.reduce((s, x) => s + x.rate, 0) + extraBeds * t.extraBedRate * nights);
    const discount = chance(0.1) ? Math.min(roomCharges, pick([200, 300, 500])) : 0;
    const taxable = money(roomCharges - discount);
    const taxPercent = taxable / nights > 7500 ? 18 : 5;
    const taxAmount = money((taxable * taxPercent) / 100);

    let status: "RESERVED" | "CHECKED_IN" | "CHECKED_OUT" | "CANCELLED" | "NO_SHOW";
    if (p.forceStatus) status = p.forceStatus;
    else if (p.to < 0) status = "CHECKED_OUT";
    else if (p.to === 0) status = chance(0.6) ? "CHECKED_OUT" : "CHECKED_IN"; // aaj jaane wale — kuch abhi bhi ruke
    else if (p.from < 0) status = "CHECKED_IN";
    // aaj aane wale — aadhe aa gaye (pichhla guest abhi gaya na ho toh nahi)
    else if (p.from === 0) status = !occupiedRooms.has(p.room.id) && chance(0.5) ? "CHECKED_IN" : "RESERVED";
    else status = "RESERVED";

    const id = randomUUID();
    const g = p.forceStatus ? newGuest() : chance(0.02) ? newGuest(pick(FOREIGN)) : guestFor();
    const source = p.groupId ? "PHONE" : pick(SOURCES);
    const createdAt = at(day(Math.min(p.from, 0) - int(1, 12)), int(9, 21), int(0, 59));
    const adults = Math.min(int(1, 3), p.room.typeName === "Family Room" ? 4 : 2);

    const myCharges: { amount: number; createdAt: Date; description: string }[] = [];
    if ((status === "CHECKED_OUT" || status === "CHECKED_IN") && chance(0.35)) {
      for (let i = 0; i < int(1, 3); i++) {
        const e = pick(EXTRAS);
        const when = at(day(Math.min(p.from + int(0, Math.max(0, nights - 1)), 0)), int(8, 22));
        myCharges.push({ description: e.d, amount: int(e.lo, e.hi), createdAt: when });
      }
    }
    const extraCharges = money(myCharges.reduce((s, c) => s + c.amount, 0));
    const total = money(taxable + taxAmount + extraCharges);

    const b: Prisma.BookingCreateManyInput = {
      id, restaurantId: R, outletId: O, bookingNumber: "", guestId: g.id!, roomId: p.room.id, roomTypeId: t.id,
      status, source, checkIn, checkOut, adults, children: chance(0.25) ? 1 : 0, extraBeds,
      ratePerNight: nightRates[0].rate, extraBedRate: t.extraBedRate, nightRates, groupId: p.groupId ?? null,
      publicToken: randomBytes(12).toString("base64url"), discount, createdById: U, createdAt,
      notes: p.groupId ? "Company offsite" : chance(0.08) ? pick(["Late arrival ~11 pm", "Needs ground floor", "Honeymoon — flowers", "Early check-in requested", "Veg food only"]) : null,
    };
    if (status === "CHECKED_IN" || status === "CHECKED_OUT") b.checkedInAt = at(checkIn, int(12, 18), int(0, 59));
    if (status === "CHECKED_OUT") {
      b.checkedOutAt = at(checkOut, int(8, 11), int(0, 59));
      Object.assign(b, { roomCharges, extraCharges, taxPercent, taxAmount, total });
    }
    if (status === "CANCELLED") { b.cancelledAt = at(day(Math.min(p.from, 0) - 1), 15); b.cancelReason = pick(["Plan changed", "Booked elsewhere", "Flight cancelled", "Guest did not confirm"]); }
    bookings.push(b);
    for (const c of myCharges) charges.push({ id: randomUUID(), bookingId: id, description: c.description, amount: c.amount, createdById: U, createdAt: c.createdAt });

    // Paise — advance (kuch), check-out pe poora; ruke hue guest ka thoda baaki
    const adv = status !== "CANCELLED" && status !== "NO_SHOW" && chance(0.45) ? Math.round((total * pick([0.2, 0.3, 0.5])) / 100) * 100 : 0;
    if (adv > 0) payments.push({ id: randomUUID(), bookingId: id, amount: adv, method: pick(PAY), note: "Advance", createdById: U, createdAt: new Date(createdAt.getTime() + 600_000) });
    if (status === "CHECKED_OUT" && total - adv > 0) payments.push({ id: randomUUID(), bookingId: id, amount: money(total - adv), method: pick(PAY), note: null, createdById: U, createdAt: b.checkedOutAt as Date });
    if (status === "NO_SHOW" && chance(0.5)) payments.push({ id: randomUUID(), bookingId: id, amount: 500, method: "UPI", note: "Advance (kept)", createdById: U, createdAt });

    if (status === "CHECKED_IN") { occupiedRooms.add(p.room.id); inHouse.push({ bookingId: id, roomId: p.room.id, room: p.room.number }); }
    if (status === "CHECKED_OUT" && p.to === 0) cleaningRooms.add(p.room.id);
  }

  // Booking number — banne ke kram se; bill number — check-out ke kram se
  const prevBk = (await db.counter.findUnique({ where: { key: `booking:${O}` } }))?.value ?? 0;
  const prevHb = (await db.counter.findUnique({ where: { key: `hotelbill:${O}` } }))?.value ?? 0;
  bookings.sort((a, b) => (a.createdAt as Date).getTime() - (b.createdAt as Date).getTime());
  bookings.forEach((b, i) => (b.bookingNumber = `BK-${String(prevBk + i + 1).padStart(4, "0")}`));
  const out = bookings.filter((b) => b.status === "CHECKED_OUT").sort((a, b) => (a.checkedOutAt as Date).getTime() - (b.checkedOutAt as Date).getTime());
  out.forEach((b, i) => (b.billNumber = `HB-${String(prevHb + i + 1).padStart(4, "0")}`));

  const groupSeq = ((await db.counter.findUnique({ where: { key: `group:${O}` } }))?.value ?? 0) + 1;
  await db.bookingGroup.create({
    data: { id: groupId, restaurantId: R, outletId: O, groupNumber: `G-${String(groupSeq).padStart(4, "0")}`, name: "Infosys Team Offsite", companyName: "Infosys Ltd", companyGstin: "29AAACI4798L1ZQ", companyAddress: "Electronics City, Bengaluru", contactName: "Ramesh Iyer", contactPhone: "9845012345", createdById: U, createdAt: at(day(-3), 11) },
  });

  for (let i = 0; i < guests.length; i += 500) await db.guest.createMany({ data: guests.slice(i, i + 500) });
  for (let i = 0; i < bookings.length; i += 300) await db.booking.createMany({ data: bookings.slice(i, i + 300) });
  for (let i = 0; i < charges.length; i += 500) await db.bookingCharge.createMany({ data: charges.slice(i, i + 500) });
  for (let i = 0; i < payments.length; i += 500) await db.bookingPayment.createMany({ data: payments.slice(i, i + 500) });
  console.log(`Guests ${guests.length}, bookings ${bookings.length}, charges ${charges.length}, payments ${payments.length}`);

  const setCounter = (k: string, v: number) => db.counter.upsert({ where: { key: k }, create: { key: k, value: v }, update: { value: v } });
  await setCounter(`booking:${O}`, prevBk + bookings.length);
  await setCounter(`hotelbill:${O}`, prevHb + out.length);
  await setCounter(`group:${O}`, groupSeq);

  // ---- Room status: ruke = OCCUPIED, aaj khaali hue = CLEANING, 4 = MAINTENANCE
  const now = new Date();
  await db.room.updateMany({ where: { id: { in: [...occupiedRooms] } }, data: { status: "OCCUPIED", statusUpdatedAt: now } });
  await db.room.updateMany({ where: { id: { in: [...cleaningRooms].filter((x) => !occupiedRooms.has(x)) } }, data: { status: "CLEANING", statusUpdatedAt: now } });
  await db.room.updateMany({ where: { id: { in: maintenance.map((m) => m.id) } }, data: { status: "MAINTENANCE", statusUpdatedAt: now } });

  // ---- Maintenance tickets
  const tickets = [
    ...maintenance.map((m, i) => ({ roomId: m.id, place: null, title: ["AC not cooling", "Bathroom leakage", "TV not working", "Window glass cracked"][i], priority: i === 0 ? "URGENT" : "NORMAL", status: "IN_PROGRESS" as const, blocksRoom: true })),
    { roomId: null, place: "Lift 2", title: "Lift making noise", priority: "URGENT", status: "OPEN" as const, blocksRoom: false },
    { roomId: null, place: "Lobby", title: "Lobby light flickering", priority: "LOW", status: "OPEN" as const, blocksRoom: false },
    { roomId: rooms.find((r) => r.number === "210")!.id, place: null, title: "Geyser repaired", priority: "NORMAL", status: "DONE" as const, blocksRoom: false },
  ];
  const tkPrev = (await db.counter.findUnique({ where: { key: `ticket:${O}` } }))?.value ?? 0;
  await db.maintenanceTicket.createMany({
    data: tickets.map((t, i) => ({
      restaurantId: R, outletId: O, ticketNumber: `TK-${String(tkPrev + i + 1).padStart(4, "0")}`, ...t, createdById: U,
      createdAt: at(day(-int(0, 3)), int(9, 18)), doneAt: t.status === "DONE" ? at(day(-1), 16) : null, cost: t.status === "DONE" ? 1200 : null, resolution: t.status === "DONE" ? "Heating element replaced" : null,
    })),
  });
  await setCounter(`ticket:${O}`, tkPrev + tickets.length);

  // ---- Stock + free items se jodna
  const stockDefs = [
    { name: "Towel", unit: "pcs", quantity: 180, lowAt: 40 },
    { name: "Water bottle", unit: "bottle", quantity: 35, lowAt: 50 }, // kam — alert dikhe
    { name: "Pillow", unit: "pcs", quantity: 60, lowAt: 15 },
    { name: "Blanket", unit: "pcs", quantity: 70, lowAt: 15 },
    { name: "Toothbrush kit", unit: "pcs", quantity: 240, lowAt: 60 },
    { name: "Soap & shampoo", unit: "packet", quantity: 300, lowAt: 80 },
    { name: "Toilet paper", unit: "roll", quantity: 12, lowAt: 30 }, // kam
    { name: "Bedsheet", unit: "pcs", quantity: 260, lowAt: 60 },
  ];
  const stock = stockDefs.map((s) => ({ id: randomUUID(), restaurantId: R, outletId: O, ...s }));
  await db.hotelStock.createMany({ data: stock });
  await db.hotelStockMove.createMany({ data: stock.map((s) => ({ stockId: s.id, change: s.quantity, reason: "IN", note: "Opening stock", createdById: U, createdAt: at(day(-14), 10) })) });
  const items = await db.serviceItem.findMany({ where: { outletId: O, kind: "FREE" } });
  for (const it of items) {
    const s = stock.find((x) => x.name.toLowerCase() === it.name.toLowerCase()) ?? (it.name === "Extra pillow" ? stock[2] : null);
    if (s) await db.serviceItem.update({ where: { id: it.id }, data: { stockId: s.id } });
  }

  // ---- Food menu (room service)
  const MENU: { cat: string; items: [string, number, "VEG" | "NON_VEG" | "EGG", boolean?][] }[] = [
    { cat: "Breakfast", items: [["Aloo Paratha (2)", 180, "VEG", true], ["Poha", 120, "VEG"], ["Masala Omelette", 150, "EGG"], ["Bread Butter Toast", 90, "VEG"], ["Continental Breakfast", 450, "VEG"]] },
    { cat: "Main Course", items: [["Dal Makhani", 280, "VEG", true], ["Paneer Butter Masala", 320, "VEG", true], ["Butter Chicken", 420, "NON_VEG"], ["Veg Biryani", 300, "VEG"], ["Chicken Biryani", 380, "NON_VEG"], ["Rajasthani Thali", 450, "VEG"]] },
    { cat: "Breads & Rice", items: [["Butter Naan", 60, "VEG"], ["Tandoori Roti", 30, "VEG"], ["Jeera Rice", 180, "VEG"]] },
    { cat: "Snacks", items: [["Veg Sandwich", 150, "VEG"], ["French Fries", 140, "VEG"], ["Chicken Tikka", 360, "NON_VEG"], ["Paneer Pakoda", 220, "VEG"]] },
    { cat: "Beverages", items: [["Masala Chai", 60, "VEG", true], ["Filter Coffee", 90, "VEG"], ["Fresh Lime Soda", 110, "VEG"], ["Cold Coffee", 160, "VEG"], ["Mineral Water 1L", 40, "VEG"]] },
    { cat: "Desserts", items: [["Gulab Jamun (2)", 90, "VEG"], ["Ice Cream", 120, "VEG"]] },
  ];
  const catCount = await db.menuCategory.count({ where: { outletId: O } });
  for (const [ci, c] of MENU.entries()) {
    const cat = await db.menuCategory.create({ data: { outletId: O, name: c.cat, sortOrder: catCount + ci + 1 } });
    await db.menuItem.createMany({ data: c.items.map(([name, price, foodType, best], i) => ({ categoryId: cat.id, outletId: O, name, basePrice: price, foodType, isBestseller: !!best, sortOrder: i + 1 })) });
  }

  // ---- Guest info (WiFi waghera) — khaali ho toh bharo
  const gi = await db.guestInfo.findUnique({ where: { outletId: O } });
  const infoText = "Breakfast: 7:30 – 10:30 am, ground floor restaurant\nCheck-out: 11 am\nPool: 7 am – 8 pm, 2nd floor\nNo smoking in rooms";
  await db.guestInfo.upsert({
    where: { outletId: O },
    create: { outletId: O, wifiName: "Nexa_Guest", wifiPassword: "nexa@2026", whatsappNumber: "7357298271", receptionPhone: "07357298271", infoText, emergency: [{ label: "Police", phone: "112" }, { label: "Ambulance", phone: "108" }, { label: "Fire", phone: "101" }] },
    update: { wifiName: "Nexa_Guest", wifiPassword: "nexa@2026", infoText: gi?.infoText && gi.infoText.length > 20 ? undefined : infoText, receptionPhone: gi?.receptionPhone ?? "07357298271" },
  });

  // ---- Room service requests — ruke hue guests se
  const free = await db.serviceItem.findMany({ where: { outletId: O, kind: "FREE", isActive: true } });
  const chai = await db.menuItem.findFirstOrThrow({ where: { outletId: O, name: "Masala Chai" } });
  const sandwich = await db.menuItem.findFirstOrThrow({ where: { outletId: O, name: "Veg Sandwich" } });
  const reqs: Prisma.ServiceRequestCreateManyInput[] = [];
  const sample = inHouse.slice(0, 14);
  sample.forEach((h, i) => {
    const base = { restaurantId: R, outletId: O, roomId: h.roomId, bookingId: h.bookingId, createdAt: new Date(now.getTime() - int(5, 240) * 60_000) };
    if (i < 6) {
      const it = pick(free);
      reqs.push({ ...base, kind: "ITEMS", items: [{ itemId: it.id, name: it.name, qty: int(1, 2), price: 0 }], status: i < 4 ? "NEW" : "DONE", handledById: i < 4 ? null : U });
    } else if (i < 9) {
      reqs.push({ ...base, kind: "STAFF", staffType: pick(["CLEAN_ROOM", "HELP", "LATE_CHECKOUT"]), status: i === 8 ? "ACCEPTED" : "NEW" });
    } else if (i < 12) {
      reqs.push({ ...base, kind: "ORDER", items: [{ itemId: chai.id, name: chai.name, qty: 2, price: 60 }, { itemId: sandwich.id, name: sandwich.name, qty: 1, price: 150 }], total: 270, status: i === 9 ? "NEW" : "ACCEPTED" });
    } else {
      reqs.push({ ...base, kind: "FEEDBACK", message: i === 12 ? "Room was very clean, staff is polite" : "AC is a bit noisy at night", rating: i === 12 ? 5 : 3, status: "NEW" });
    }
  });
  await db.serviceRequest.createMany({ data: reqs });

  console.log(`In-house ${occupiedRooms.size}, cleaning ${cleaningRooms.size}, maintenance ${maintenance.length}, requests ${reqs.length}`);
  console.log("Ho gaya.");
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => db.$disconnect());
