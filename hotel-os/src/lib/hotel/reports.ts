import { db } from "@/lib/db";
import { addDays, computeBill, dateKey, money, nightsBetween, parseDateKey, rateForNights } from "@/lib/hotel";
import { istDayEnd, istDayStart } from "@/lib/hotel/date-range";
import { TAX_SELECT, readBreakup, readTax } from "@/lib/hotel/tax";

// Reports ka hisaab — ek property (outlet), IST dates [from, to] dono shamil.
// Kamai = jin bills ka check-out in dino mein hua. Occupancy = in dino ki bhari raatein.
// Roz ka hisaab: room ka kiraya raat-raat (jis raat ruka), bill check-out ke din, paisa jis din mila.

export type ReportRange = { from: string; to: string };

const SOURCE_LABEL: Record<string, string> = {
  WALK_IN: "Walk-in",
  PHONE: "Phone",
  ONLINE: "Online (other site)",
  BOOKING_COM: "Booking.com",
  MAKEMYTRIP: "MakeMyTrip",
  GOIBIBO: "Goibibo",
  AGODA: "Agoda",
  AGENT: "Travel agent",
  QR: "QR (self booking)",
  OTHER: "Other",
};

export function sourceLabel(s: string) {
  return SOURCE_LABEL[s] ?? s;
}

export async function hotelReport(outletId: string, r: ReportRange) {
  const from = parseDateKey(r.from)!;
  const to = parseDateKey(r.to)!;
  const endExclusive = addDays(to, 1);
  const days = nightsBetween(from, endExclusive);
  const fromTime = istDayStart(r.from);
  const toTime = istDayEnd(r.to);

  const [roomCount, stays, bills, payments, created, roomService, outlet] = await Promise.all([
    db.room.count({ where: { outletId, isActive: true } }),
    // Bhari raatein — check-in / check-out wali bookings jo in dino se takraati hain
    db.booking.findMany({
      where: { outletId, status: { in: ["CHECKED_IN", "CHECKED_OUT"] }, checkIn: { lt: endExclusive }, checkOut: { gt: from } },
      select: {
        status: true,
        checkIn: true,
        checkOut: true,
        ratePerNight: true,
        nightRates: true,
        extraBeds: true,
        extraBedRate: true,
        mealRate: true,
        adults: true,
        children: true,
        discount: true,
        roomCharges: true,
        extraCharges: true,
        taxBreakup: true,
      },
    }),
    // Kamai — in dino check-out hue bills
    db.booking.findMany({
      where: { outletId, status: "CHECKED_OUT", checkedOutAt: { gte: fromTime, lte: toTime } },
      include: { payments: { select: { amount: true } }, charges: { select: { amount: true, gstPercent: true } } },
    }),
    db.bookingPayment.findMany({
      where: { createdAt: { gte: fromTime, lte: toTime }, booking: { outletId } },
      select: { amount: true, method: true, createdAt: true },
    }),
    db.booking.groupBy({
      by: ["source"],
      where: { outletId, createdAt: { gte: fromTime, lte: toTime }, status: { notIn: ["CANCELLED"] } },
      _count: { _all: true },
    }),
    db.serviceRequest.aggregate({
      where: { outletId, kind: "ORDER", status: "DONE", updatedAt: { gte: fromTime, lte: toTime } },
      _sum: { total: true },
      _count: { _all: true },
    }),
    db.outlet.findUnique({ where: { id: outletId }, select: { restaurant: { select: TAX_SELECT } } }),
  ]);
  const taxSettings = readTax(outlet?.restaurant);

  // Har din kitne room bhare + us raat ka room kiraya (discount ke baad, service charge ke saath, GST ke bina)
  const perDay = new Map<string, { occupied: number; revenue: number; roomIncome: number; received: number }>();
  for (let i = 0; i < days; i++) perDay.set(dateKey(addDays(from, i)), { occupied: 0, revenue: 0, roomIncome: 0, received: 0 });
  for (const s of stays) {
    const nights = nightsBetween(s.checkIn, s.checkOut);
    // Raat-raat ka kiraya (rate calendar + extra bed + meal plan) — discount / service charge usi anupaat mein baantte hain
    const perNight = rateForNights(s, nights).map((rate) => rate + s.extraBeds * Number(s.extraBedRate ?? 0) + Number(s.mealRate ?? 0) * (s.adults + s.children));
    const gross = perNight.reduce((sum, x) => sum + x, 0);
    let net: number;
    if (s.status === "CHECKED_OUT" && s.roomCharges != null) {
      // Bill band — wahi rakam jo "Room revenue" mein ginti hai
      net = Number(s.roomCharges) - Number(s.discount ?? 0) + readBreakup(s.taxBreakup, Number(s.extraCharges ?? 0)).roomService;
    } else {
      // Abhi ruka hua — ab tak ke rate se
      const live = computeBill({ ...s, charges: [], payments: [] }, taxSettings);
      net = live.taxable + live.roomService;
    }
    for (let i = 0; i < nights; i++) {
      const row = perDay.get(dateKey(addDays(s.checkIn, i)));
      if (!row) continue;
      row.occupied++;
      row.roomIncome += gross > 0 ? (perNight[i] / gross) * net : net / nights;
    }
  }
  // Paisa — jis din (IST) mila
  for (const p of payments) {
    const row = perDay.get(dateKey(new Date(p.createdAt.getTime() + 5.5 * 3600_000)));
    if (row) row.received += Number(p.amount);
  }
  const roomNightsSold = Array.from(perDay.values()).reduce((sum, d) => sum + d.occupied, 0);

  let roomRevenue = 0;
  let tax = 0;
  let extras = 0;
  // Advanced billing — meal plan ki kamai room se alag
  let mealPlan = 0;
  let total = 0;
  let billedNights = 0;
  let pendingDue = 0;
  const bySource = new Map<string, { bookings: number; revenue: number }>();
  for (const b of bills) {
    const t = b.total != null ? Number(b.total) : computeBill(b, taxSettings).total;
    // Service charge room ki kamai mein; GST = room + extras; extras GST ke bina
    const br = readBreakup(b.taxBreakup, Number(b.extraCharges ?? 0));
    let room = Number(b.roomCharges ?? 0) - Number(b.discount ?? 0) + br.roomService;
    let plan = br.planCharges + br.planService;
    if (taxSettings.advanced) {
      // Room tariff ke andar wala ("har guest har raat") meal plan bhi meal plan ki kamai mein
      const inRoom = Math.min(Math.max(0, room), Number(b.mealRate ?? 0) * (b.adults + b.children) * nightsBetween(b.checkIn, b.checkOut));
      room -= inRoom;
      plan += inRoom;
    }
    roomRevenue += room;
    mealPlan += plan;
    tax += Number(b.taxAmount ?? 0) + br.planTax + br.extrasTax;
    extras += br.extrasBase + br.extrasService;
    total += t;
    billedNights += nightsBetween(b.checkIn, b.checkOut);
    const paid = b.payments.reduce((s, p) => s + Number(p.amount), 0);
    if (t - paid > 0.5) pendingDue += t - paid;
    const key = dateKey(new Date((b.checkedOutAt ?? new Date()).getTime() + 5.5 * 3600_000));
    const day = perDay.get(key);
    if (day) day.revenue += t;
    const src = bySource.get(b.source) ?? { bookings: 0, revenue: 0 };
    src.revenue += t;
    bySource.set(b.source, src);
  }
  for (const c of created) {
    const src = bySource.get(c.source) ?? { bookings: 0, revenue: 0 };
    src.bookings = c._count._all;
    bySource.set(c.source, src);
  }

  const byMethod = new Map<string, number>();
  for (const p of payments) byMethod.set(p.method, (byMethod.get(p.method) ?? 0) + Number(p.amount));

  return {
    from: r.from,
    to: r.to,
    days,
    rooms: roomCount,
    roomNightsSold,
    occupancy: roomCount && days ? Math.round((roomNightsSold / (roomCount * days)) * 1000) / 10 : 0,
    bills: bills.length,
    roomRevenue: money(roomRevenue),
    tax: money(tax),
    extras: money(extras),
    mealPlan: money(mealPlan),
    advanced: taxSettings.advanced,
    total: money(total),
    adr: billedNights ? money(roomRevenue / billedNights) : 0,
    revPar: roomCount && days ? money(roomRevenue / (roomCount * days)) : 0,
    pendingDue: money(pendingDue),
    roomService: { orders: roomService._count._all, total: money(Number(roomService._sum.total ?? 0)) },
    received: money(payments.reduce((s, p) => s + Number(p.amount), 0)),
    byMethod: Array.from(byMethod, ([method, amount]) => ({ method, amount: money(amount) })).sort((a, b) => b.amount - a.amount),
    bySource: Array.from(bySource, ([source, v]) => ({ source, label: sourceLabel(source), bookings: v.bookings, revenue: money(v.revenue) })).sort(
      (a, b) => b.revenue - a.revenue || b.bookings - a.bookings
    ),
    daily: Array.from(perDay, ([day, v]) => ({
      day,
      occupied: v.occupied,
      occupancy: roomCount ? Math.round((v.occupied / roomCount) * 100) : 0,
      roomIncome: money(v.roomIncome),
      revenue: money(v.revenue),
      received: money(v.received),
    })),
  };
}

// Range padho — na ho toh is mahine ka (IST). Max 1 saal
export function reportRange(url: URL): ReportRange | null {
  const today = dateKey(new Date(Date.now() + 5.5 * 3600_000));
  const from = url.searchParams.get("from") || `${today.slice(0, 8)}01`;
  const to = url.searchParams.get("to") || today;
  const f = parseDateKey(from);
  const t = parseDateKey(to);
  if (!f || !t || t < f || nightsBetween(f, t) > 366) return null;
  return { from, to };
}
