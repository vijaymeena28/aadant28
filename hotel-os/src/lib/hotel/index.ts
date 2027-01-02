// hotel ka core hisaab. Restaurant code isse import nahi karta.
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { todayKey } from "@/lib/time";
import { extrasOf, readBreakup, roomTax, type SavedBreakup, type TaxSettings } from "@/lib/hotel/tax";
import { hourlyClashForNights } from "@/lib/hotel/hourly-clash";
import { holdClash } from "@/lib/hotel/hold";

// Hotel ka saara hisaab — raat ginna, GST slab, room lock, overlap check, bill

const DAY_MS = 86_400_000;

// Booking abhi room ko gher rahi hai (inke dates pe doosri booking nahi)
export const ACTIVE_BOOKING = ["RESERVED", "CHECKED_IN"] as const;

// OTA (iCal) ki booking room rokti hai — jab tak us guest ki yahan booking na bani ho
// (bani toh wahi booking rokti hai; woh cancel / no-show hui toh OTA wali phir se rokti hai)
export const BLOCK_BUSY: Prisma.ExternalBlockWhereInput = {
  OR: [{ bookingId: null }, { booking: { is: { status: { in: ["CANCELLED", "NO_SHOW"] } } } }],
};

export const ID_TYPES = ["AADHAAR", "DL", "PASSPORT", "VOTER", "OTHER"] as const;
// BOOKING_COM / MAKEMYTRIP / GOIBIBO / AGODA — us site ki booking (OTA par ginti haath wali: site ne khud ginti ghatayi)
export const BOOKING_SOURCES = ["WALK_IN", "PHONE", "ONLINE", "BOOKING_COM", "MAKEMYTRIP", "GOIBIBO", "AGODA", "AGENT", "QR", "OTHER"] as const;
export const PAY_METHODS = ["CASH", "UPI", "CARD", "OTHER"] as const;

// "2026-10-08" → us din ki UTC midnight (DB mein @db.Date)
export function parseDateKey(v: unknown): Date | null {
  const s = String(v ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const d = new Date(`${s}T00:00:00.000Z`);
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== s ? null : d;
}

export function dateKey(d: Date) {
  return d.toISOString().slice(0, 10);
}

// Aaj (IST) ki date
export function today() {
  return parseDateKey(todayKey())!;
}

export function addDays(d: Date, n: number) {
  return new Date(d.getTime() + n * DAY_MS);
}

// Kitni raatein — same din aana-jaana bhi 1 raat gina jaata hai
export function nightsBetween(checkIn: Date, checkOut: Date) {
  return Math.max(1, Math.round((checkOut.getTime() - checkIn.getTime()) / DAY_MS));
}

// Transaction ke andar se user ko dikhne wali galti (400/404/409)
export class HotelError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

export const money = (n: number) => Math.round(n * 100) / 100;

// Ek room pe ek waqt mein ek hi booking transaction — do log ek saath same room book na kar paayein
export async function lockRoom(tx: Prisma.TransactionClient, roomId: string) {
  await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtext(${`room:${roomId}`}))`;
}

// In dates pe is room ki koi aur booking? (checkOut wala din agle guest ka ho sakta hai)
export async function findClash(
  tx: Prisma.TransactionClient,
  roomId: string,
  checkIn: Date,
  checkOut: Date,
  excludeBookingId?: string,
  // OTA guest ka check-in — usi OTA booking se clash nahi
  excludeBlockId?: string,
  // Website guest ka apna hold (payment ke baad usi ki booking ban rahi hai)
  excludeHoldRequestId?: string
) {
  const own = await tx.booking.findFirst({
    where: {
      roomId,
      status: { in: [...ACTIVE_BOOKING] },
      checkIn: { lt: checkOut },
      checkOut: { gt: checkIn },
      ...(excludeBookingId ? { id: { not: excludeBookingId } } : {}),
    },
    select: { bookingNumber: true, checkIn: true, checkOut: true, guest: { select: { name: true } } },
  });
  if (own) return own;
  // OTA (Airbnb / Booking.com) ki booking — iCal se aayi
  const ext = await tx.externalBlock.findFirst({
    where: { roomId, start: { lt: checkOut }, end: { gt: checkIn }, ...BLOCK_BUSY, ...(excludeBlockId ? { id: { not: excludeBlockId } } : {}) },
    select: { start: true, end: true, summary: true, importId: true },
  });
  if (ext) {
    const src = await tx.roomCalendarImport.findUnique({ where: { id: ext.importId }, select: { name: true } });
    return { bookingNumber: src?.name ?? "Other site", checkIn: ext.start, checkOut: ext.end, guest: { name: ext.summary || "booked outside" } };
  }
  // Website guest payment kar raha hai — room 15 minute ke liye ruka hai (lib/hotel/hold.ts)
  const held = await holdClash(tx, roomId, checkIn, checkOut, excludeHoldRequestId);
  if (held) return held;
  // Ghante wala guest (hourly stay) — in dino ke samay mein isi room mein
  return hourlyClashForNights(tx, roomId, checkIn, checkOut);
}

export function clashMessage(c: { bookingNumber: string; checkIn: Date; checkOut: Date; guest: { name: string }; text?: string }) {
  if (c.text) return c.text;
  return `Room is already booked ${dateKey(c.checkIn)} to ${dateKey(c.checkOut)} (${c.bookingNumber}, ${c.guest.name})`;
}

type Num = Prisma.Decimal | number | null;
const n = (v: Num) => Number(v ?? 0);

export interface BillInput {
  checkIn: Date;
  checkOut: Date;
  ratePerNight: Num;
  extraBeds: number;
  extraBedRate: Num;
  discount: Num;
  // gstPercent = charge ka apna GST % (amenity); na ho toh hotel ki setting
  charges: { amount: Num; gstPercent?: Num }[];
  payments: { amount: Num }[];
  // Advanced billing — tariff ka meal plan wala hissa (har raat, GST ke bina) aur uska GST %
  planPerNight?: Num;
  planTaxPercent?: Num;
  // Rate calendar — raat-raat ka rate; na ho / kam pade toh ratePerNight
  nightRates?: unknown;
  // Meal plan — har guest har raat (room kiraye mein judta hai, GST bhi usi ke saath)
  mealRate: Num;
  adults: number;
  children: number;
}

// Har raat ka room rate (extra bed alag) — nightRates ho toh usse, warna ratePerNight
export function rateForNights(b: Pick<BillInput, "ratePerNight" | "nightRates">, nights: number) {
  const list = Array.isArray(b.nightRates) ? (b.nightRates as { rate: number }[]).map((x) => Number(x.rate)).filter((x) => Number.isFinite(x)) : [];
  const out: number[] = [];
  for (let i = 0; i < nights; i++) out.push(list[i] ?? n(b.ratePerNight));
  return out;
}

export interface Bill {
  nights: number;
  perNight: number;
  // Room kiraya + extra bed + meal plan (sab milake)
  roomCharges: number;
  // Isme se meal plan ka hissa (bill pe alag line)
  mealCharges: number;
  discount: number;
  taxable: number;
  // Room ka service charge (owner Settings) — GST isi ke saath
  servicePercent: number;
  roomService: number;
  taxPercent: number;
  taxAmount: number;
  // taxable + service charge + GST
  roomTotal: number;
  // Staff ke daale extra charges ka jod (jaise daale)
  extraCharges: number;
  // Extras — GST ke bina rakam, service charge, GST (andar ho ya upar se)
  extrasBase: number;
  extrasService: number;
  extrasTaxPercent: number;
  extrasTax: number;
  extrasTaxIncluded: boolean;
  extrasTotal: number;
  // Extras ka GST jo bill pe upar se juda (GST andar ho toh sirf service charge ka)
  extrasTaxAdded: number;
  // Advanced billing — meal plan wala hissa: rakam, service charge, GST (na ho toh sab 0)
  planCharges: number;
  planService: number;
  planTaxPercent: number;
  planTax: number;
  planTotal: number;
  total: number;
  paid: number;
  due: number;
}

// Bill — room rent (+ extra bed + meal) − discount, us pe service charge + GST; extras pe owner ki setting ka GST / service charge
export function computeBill(b: BillInput, tax: TaxSettings, checkOutOverride?: Date): Bill {
  const nights = nightsBetween(b.checkIn, checkOutOverride ?? b.checkOut);
  // Meal plan — guest × raat × rate; room tariff ka hissa, isliye GST bhi usi slab se
  const mealCharges = money(n(b.mealRate) * (b.adults + b.children) * nights);
  const roomCharges = money(rateForNights(b, nights).reduce((sum, r) => sum + r, 0) + b.extraBeds * n(b.extraBedRate) * nights + mealCharges);
  // Ek raat ka (average — rate calendar mein raatein alag ho sakti hain)
  const perNight = money(roomCharges / nights);
  const discount = money(Math.min(n(b.discount), roomCharges));
  const taxable = money(roomCharges - discount);
  // Slab discount ke baad wale ek raat ke rate se
  const room = roomTax(taxable, nights, tax);
  const extras = extrasOf(b.charges, tax);
  // Meal plan wala hissa — alag line, apna GST (discount sirf room pe)
  const planCharges = money(n(b.planPerNight ?? 0) * nights);
  const planTaxPercent = planCharges > 0 ? n(b.planTaxPercent ?? 0) : 0;
  const planService = money((planCharges * tax.servicePercent) / 100);
  const planTax = money(((planCharges + planService) * planTaxPercent) / 100);
  const planTotal = money(planCharges + planService + planTax);
  const total = money(room.roomTotal + planTotal + extras.extrasTotal);
  const paid = money(b.payments.reduce((s, p) => s + n(p.amount), 0));
  return { nights, perNight, roomCharges, mealCharges, discount, taxable, ...room, ...extras, planCharges, planService, planTaxPercent, planTax, planTotal, total, paid, due: money(total - paid) };
}

// Check-out pe booking mein save hone wala hissa
export function breakupOf(bill: Bill): SavedBreakup {
  const { servicePercent, roomService, extrasBase, extrasService, extrasTaxPercent, extrasTax, extrasTaxIncluded, extrasTaxAdded, planCharges, planService, planTaxPercent, planTax } = bill;
  return { servicePercent, roomService, extrasBase, extrasService, extrasTaxPercent, extrasTax, extrasTaxIncluded, extrasTaxAdded, planCharges, planService, planTaxPercent, planTax };
}

// Check-out ho gaya toh save hua bill (baad mein GST / service charge setting badle toh bhi wahi); paid hamesha abhi ka
export function finalBill(
  live: Bill,
  b: { status: string; roomCharges: Num; discount: Num; taxPercent: Num; taxAmount: Num; extraCharges: Num; total: Num; taxBreakup: unknown }
): Bill {
  if (b.status !== "CHECKED_OUT" || b.total == null) return live;
  const roomCharges = n(b.roomCharges);
  const discount = n(b.discount);
  const taxable = money(roomCharges - discount);
  const taxAmount = n(b.taxAmount);
  const extraCharges = n(b.extraCharges);
  const saved = readBreakup(b.taxBreakup, extraCharges);
  const total = n(b.total);
  return {
    ...live,
    roomCharges,
    discount,
    taxable,
    taxPercent: n(b.taxPercent),
    taxAmount,
    roomTotal: money(taxable + saved.roomService + taxAmount),
    extraCharges,
    ...saved,
    extrasTotal: money(saved.extrasBase + saved.extrasService + saved.extrasTax),
    planTotal: money(saved.planCharges + saved.planService + saved.planTax),
    total,
    due: money(total - live.paid),
  };
}

// 10 digit mobile — "+91 98765-43210" bhi chale
export function cleanPhone(v: unknown) {
  const d = String(v ?? "").replace(/\D/g, "").replace(/^91(?=\d{10}$)/, "");
  return /^[6-9]\d{9}$/.test(d) ? d : null;
}

// Videshi guest (Form C) — null = Indian guest
const f60 = z.string().trim().max(60).optional().default("");
export const foreignSchema = z
  .object({
    nationality: z.string().trim().min(2, "Enter the nationality").max(60),
    passportNo: z.string().trim().min(3, "Enter the passport number").max(30),
    passportIssue: f60,
    passportExpiry: f60,
    visaNo: z.string().trim().min(2, "Enter the visa number").max(30),
    visaType: f60,
    visaExpiry: f60,
    arrivedInIndia: f60,
    arrivedFrom: f60,
    nextDestination: f60,
    purpose: f60,
  })
  .nullable()
  .optional();
