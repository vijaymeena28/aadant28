import { db } from "@/lib/db";
import { addDays, dateKey, today } from "@/lib/hotel";
import { hotelReport } from "@/lib/hotel/reports";
import { startOfToday } from "@/lib/time";

// Roz raat ka hisaab (night audit) — "Aaj 8/10 room bhare, ₹24,500 kamai, kal 3 check-out, 2 aane wale"
// + "dhyan do" list: guest nahi aaya, check-out ki date nikal gayi, baaki paisa, cash drawer khula, payment hatayi gayi.
// Har property (outlet) ka alag; owner ko phone notification + email

const rs = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const names = (list: string[], max = 3) => list.slice(0, max).join(", ") + (list.length > max ? ` +${list.length - max} more` : "");
const istTime = (d: Date) => d.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

export async function dailySummary(outletId: string) {
  const now = today();
  const key = dateKey(now);
  const tomorrow = addDays(now, 1);
  const dayStart = startOfToday();
  const [r, arrivals, departures, pending, service, notArrived, overdue, openShift, refunds, discounted, removedPayments] = await Promise.all([
    hotelReport(outletId, { from: key, to: key }),
    db.booking.count({ where: { outletId, status: "RESERVED", checkIn: tomorrow } }),
    db.booking.count({ where: { outletId, status: "CHECKED_IN", checkOut: tomorrow } }),
    db.bookingRequest.count({ where: { outletId, status: "PENDING", holdUntil: null } }),
    db.serviceRequest.count({ where: { outletId, status: { in: ["NEW", "ACCEPTED"] } } }),
    // Aaj (ya pehle) aana tha, aaya nahi — no-show ho sakta hai
    db.booking.findMany({ where: { outletId, status: "RESERVED", checkIn: { lte: now } }, select: { guest: { select: { name: true } }, room: { select: { number: true } } }, take: 50 }),
    // Check-out ki date aaj ya pehle thi, abhi bhi andar
    db.booking.findMany({ where: { outletId, status: "CHECKED_IN", checkOut: { lte: now } }, select: { room: { select: { number: true } } }, take: 50 }),
    db.cashShift.findFirst({ where: { outletId, status: "OPEN" }, select: { openedAt: true } }),
    db.bookingPayment.aggregate({ where: { booking: { outletId }, createdAt: { gte: dayStart }, amount: { lt: 0 } }, _sum: { amount: true }, _count: { _all: true } }),
    db.booking.aggregate({ where: { outletId, status: "CHECKED_OUT", checkedOutAt: { gte: dayStart }, discount: { gt: 0 } }, _sum: { discount: true }, _count: { _all: true } }),
    db.auditLog.findMany({ where: { action: "BOOKING_PAYMENT_DELETE", createdAt: { gte: dayStart }, entityId: { not: null } }, select: { entityId: true } }),
  ]);
  // Audit log mein outlet nahi — hatayi gayi payments sirf is property ki bookings ki gino
  const removedHere = removedPayments.length
    ? await db.booking.count({ where: { outletId, id: { in: removedPayments.map((a) => a.entityId!) } } })
    : 0;

  const occupied = r.daily[0]?.occupied ?? 0;
  const by = (m: string) => r.byMethod.find((x) => x.method === m)?.amount ?? 0;
  const other = r.byMethod.filter((x) => !["CASH", "UPI", "CARD"].includes(x.method)).reduce((s, x) => s + x.amount, 0);
  const refundTotal = -Number(refunds._sum.amount ?? 0);
  const discountTotal = Number(discounted._sum.discount ?? 0);

  const lines = [
    `Rooms: ${occupied}/${r.rooms} occupied (${r.daily[0]?.occupancy ?? 0}%)`,
    `Income today: ${rs(r.total)} from ${plural(r.bills, "check-out")}`,
    `Money received: ${rs(r.received)} (cash ${rs(by("CASH"))}, UPI ${rs(by("UPI"))}${by("CARD") ? `, card ${rs(by("CARD"))}` : ""}${other ? `, other ${rs(other)}` : ""})`,
    refundTotal > 0 ? `Refunds given: ${rs(refundTotal)} (${plural(refunds._count._all, "refund")})` : "",
    discountTotal > 0 ? `Discounts given: ${rs(discountTotal)} on ${plural(discounted._count._all, "bill")}` : "",
    `Tomorrow: ${plural(arrivals, "arrival")}, ${plural(departures, "check-out")}`,
    pending ? `${plural(pending, "booking request")} waiting` : "",
    service ? `${plural(service, "room service request")} still open` : "",
  ].filter(Boolean);

  // Dhyan do — owner ko sabse pehle dikhe
  const alerts = [
    notArrived.length ? `Not arrived: ${names(notArrived.map((b) => `${b.guest.name} (Room ${b.room.number})`))}. Mark no-show or check in.` : "",
    overdue.length ? `Check-out overdue: Room ${names(overdue.map((b) => b.room.number))}` : "",
    r.pendingDue > 0 ? `Due from guests: ${rs(r.pendingDue)}` : "",
    openShift ? `Cash drawer still open since ${istTime(openShift.openedAt)}` : "",
    removedHere ? `${plural(removedHere, "payment")} removed today` : "",
  ].filter(Boolean);

  return { key, occupied, rooms: r.rooms, total: r.total, lines, alerts };
}
