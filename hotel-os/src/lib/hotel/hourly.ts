// Ghante wala stay (hourly) — server ka saajha kaam: branch ki setting, stay ko screen ke layak banana.
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { readRates } from "./hourly-calc";

type Tx = Prisma.TransactionClient;

export const HOURLY_SOURCES = ["WALK_IN", "PHONE", "OTHER"] as const;

// Branch ki setting — na bani ho toh band
export async function hourlySetting(outletId: string, tx: Tx = db) {
  const s = await tx.hourlySetting.findUnique({ where: { outletId } });
  return { enabled: !!s?.enabled, rates: readRates(s?.rates), graceMinutes: s?.graceMinutes ?? 15 };
}

type StayRow = Prisma.HourlyStayGetPayload<{ include: { payments: true } }>;
const num = (v: Prisma.Decimal | number | null | undefined) => (v == null ? null : Number(v));
const money = (n: number) => Math.round(n * 100) / 100;

// Stay + guest / room ke naam → screen ka data
export function stayView(
  s: StayRow,
  guest: { name: string; phone: string; idType: string | null; idNumber: string | null; address: string | null } | undefined,
  room: { number: string } | undefined,
  type: { name: string; baseRate: Prisma.Decimal | number } | undefined
) {
  const paid = money(s.payments.reduce((sum, p) => sum + Number(p.amount), 0));
  const total = num(s.total);
  return {
    id: s.id,
    stayNumber: s.stayNumber,
    status: s.status,
    source: s.source,
    roomId: s.roomId,
    roomNumber: room?.number ?? "",
    roomTypeId: s.roomTypeId,
    roomType: type?.name ?? "",
    fullDayRate: type ? Number(type.baseRate) : 0,
    guestId: s.guestId,
    guestName: guest?.name ?? "",
    guestPhone: guest?.phone ?? "",
    idType: guest?.idType ?? null,
    idNumber: guest?.idNumber ?? null,
    address: guest?.address ?? null,
    start: s.startAt.toISOString(),
    end: s.endAt.toISOString(),
    hours: s.hours,
    adults: s.adults,
    children: s.children,
    rate: Number(s.rate),
    notes: s.notes,
    checkedInAt: s.checkedInAt?.toISOString() ?? null,
    checkedOutAt: s.checkedOutAt?.toISOString() ?? null,
    billNumber: s.billNumber,
    roomCharges: num(s.roomCharges),
    rateLabel: s.rateLabel,
    discount: Number(s.discount),
    taxAmount: num(s.taxAmount),
    total,
    paid,
    due: total != null ? money(total - paid) : null,
  };
}

export type HourlyStayView = ReturnType<typeof stayView>;

// Kai stays ke guest / room / room type ek saath laao (har stay pe alag query nahi)
export async function viewsOf(rows: StayRow[], tx: Tx = db) {
  const ids = (k: "guestId" | "roomId" | "roomTypeId") => [...new Set(rows.map((r) => r[k]))];
  const [guests, rooms, types] = await Promise.all([
    rows.length ? tx.guest.findMany({ where: { id: { in: ids("guestId") } }, select: { id: true, name: true, phone: true, idType: true, idNumber: true, address: true } }) : [],
    rows.length ? tx.room.findMany({ where: { id: { in: ids("roomId") } }, select: { id: true, number: true } }) : [],
    rows.length ? tx.roomType.findMany({ where: { id: { in: ids("roomTypeId") } }, select: { id: true, name: true, baseRate: true } }) : [],
  ]);
  const g = new Map(guests.map((x) => [x.id, x]));
  const r = new Map(rooms.map((x) => [x.id, x]));
  const t = new Map(types.map((x) => [x.id, x]));
  return rows.map((s) => stayView(s, g.get(s.guestId), r.get(s.roomId), t.get(s.roomTypeId)));
}
