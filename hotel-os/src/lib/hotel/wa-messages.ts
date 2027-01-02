import { after } from "next/server";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { computeBill, dateKey, nightsBetween } from "@/lib/hotel";
import { TAX_SELECT, readTax } from "@/lib/hotel/tax";
import { newToken } from "@/lib/hotel/requests";
import { feedbackLink } from "@/lib/hotel/feedback";
import { sendTemplate, waNumber, whatsappConfigured } from "@/lib/whatsapp";

// Hotel ke auto WhatsApp — booking confirm, aane se ek din pehle, check-out bill, review, owner ki raat ki summary.
// Har message Meta pe approved template se jaata hai (naam + {{n}} params neeche). Hotel ki setting (HotelWhatsApp) band ho toh kuch nahi.
// Ek booking pe ek kind ek hi baar — whatsapp_messages mein pehle "claim", phir bhejo.

export type WaKind = "BOOKING_CONFIRM" | "ARRIVAL_REMINDER" | "CHECKOUT_BILL" | "REVIEW_REQUEST" | "OWNER_SUMMARY";

// Meta WhatsApp Manager mein yahi naam aur text (Utility category, English) se template banana hai.
// Text badla toh yahan bhi badlo — params ki ginti aur kram same rehna chahiye.
export const WA_TEMPLATES: Record<WaKind, { name: string; label: string; body: string }> = {
  BOOKING_CONFIRM: {
    name: "hotel_booking_confirmed",
    label: "Booking confirmed",
    body: "Namaste {{1}}, your booking at {{2}} is confirmed.\n\nBooking: {{3}}\nRoom: {{4}}\nCheck-in: {{5}}\nCheck-out: {{6}}\nAddress: {{7}}\nReception: {{8}}\n\nSee you soon!",
  },
  ARRIVAL_REMINDER: {
    name: "hotel_arrival_reminder",
    label: "Day before arrival",
    body: "Namaste {{1}}, we look forward to welcoming you at {{2}} tomorrow, {{3}}.\n\nCheck-in from {{4}}. Room: {{5}}\nDirections: {{6}}\nReception: {{7}}",
  },
  CHECKOUT_BILL: {
    name: "hotel_checkout_bill",
    label: "Bill at check-out",
    body: "Thank you for staying at {{1}}, {{2}}.\n\n{{3}}: {{4}}\nView or download your bill: {{5}}",
  },
  REVIEW_REQUEST: {
    name: "hotel_review_request",
    label: "Google review request",
    body: "Hope you enjoyed your stay at {{1}}, {{2}}! It would mean a lot if you rate us on Google: {{3}}\n\nThank you",
  },
  OWNER_SUMMARY: {
    name: "hotel_daily_summary",
    label: "Owner's nightly report",
    body: "{{1}}: report for {{2}}\n\nNeeds attention: {{3}}\n\n{{4}}",
  },
};

const SETTING_FIELD = {
  BOOKING_CONFIRM: "bookingConfirm",
  ARRIVAL_REMINDER: "arrivalReminder",
  CHECKOUT_BILL: "checkoutBill",
  REVIEW_REQUEST: "reviewRequest",
  OWNER_SUMMARY: "ownerSummary",
} as const;

const day = (d: Date) => new Date(`${dateKey(d)}T00:00:00Z`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const rs = (n: number) => `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
const origin = () => (process.env.NEXT_PUBLIC_APP_URL || "").replace(/\/$/, "");

// Hotel ne yeh message chalu rakha hai? (master switch + us message ka switch)
async function allowed(restaurantId: string, kind: WaKind) {
  const s = await db.hotelWhatsApp.findUnique({ where: { restaurantId } });
  return s?.enabled && s[SETTING_FIELD[kind]] ? s : null;
}

// Ek hi baar — row pehle banao; pehle se hai (unique) toh dobara mat bhejo
async function claim(data: { restaurantId: string; outletId?: string; bookingId?: string; kind: WaKind; to: string }) {
  if (data.bookingId && (await db.whatsAppMessage.findFirst({ where: { bookingId: data.bookingId, kind: data.kind }, select: { id: true } }))) return null;
  // Do request ek saath aayein toh unique index rokta hai
  try {
    return await db.whatsAppMessage.create({ data });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return null;
    throw e;
  }
}

async function deliver(rowId: string, to: string, kind: WaKind, params: (string | number)[]) {
  const r = await sendTemplate(to, WA_TEMPLATES[kind].name, params);
  await db.whatsAppMessage.update({ where: { id: rowId }, data: r.sent ? { status: "SENT", providerId: r.id ?? null } : { status: "FAILED", error: r.error ?? null } });
  return r;
}

// Booking wale message — guest ko
export async function sendBookingWhatsApp(bookingId: string, kind: Exclude<WaKind, "OWNER_SUMMARY">) {
  if (!whatsappConfigured()) return { sent: false, error: "not configured" };
  const b = await db.booking.findUnique({
    where: { id: bookingId },
    include: {
      guest: { select: { name: true, phone: true } },
      room: { select: { number: true } },
      roomType: { select: { name: true } },
      charges: { select: { amount: true, gstPercent: true } },
      payments: { select: { amount: true } },
      outlet: { select: { address: true, city: true, phone: true } },
    },
  });
  if (!b) return { sent: false, error: "Booking not found" };
  if (!(await allowed(b.restaurantId, kind))) return { sent: false, error: "off" };
  const to = waNumber(b.guest.phone);
  if (!to) return { sent: false, error: "No valid phone number" };

  const [hotel, info, groupRooms] = await Promise.all([
    db.restaurant.findUnique({ where: { id: b.restaurantId }, select: { name: true, address: true, city: true, phone: true, checkInTime: true, checkOutTime: true, googleReviewUrl: true, ...TAX_SELECT } }),
    db.guestInfo.findUnique({ where: { outletId: b.outletId } }),
    b.groupId ? db.booking.findMany({ where: { groupId: b.groupId, status: { notIn: ["CANCELLED", "NO_SHOW"] } }, select: { room: { select: { number: true } } } }) : null,
  ]);
  if (!hotel) return { sent: false, error: "Hotel not found" };

  const name = b.guest.name.split(" ")[0];
  const phone = info?.receptionPhone || b.outlet.phone || hotel.phone || "-";
  const address = [b.outlet.address || hotel.address, b.outlet.city || hotel.city].filter(Boolean).join(", ");
  const nights = nightsBetween(b.checkIn, b.checkOut);
  // Group mein ek hi message — saare rooms
  const room = groupRooms && groupRooms.length > 1 ? `${groupRooms.length} rooms (${groupRooms.map((g) => g.room.number).join(", ")})` : `${b.room.number} (${b.roomType.name})`;

  let params: string[];
  if (kind === "BOOKING_CONFIRM") {
    params = [name, hotel.name, b.bookingNumber, room, `${day(b.checkIn)}, from ${hotel.checkInTime}`, `${day(b.checkOut)}, by ${hotel.checkOutTime} (${nights} night${nights === 1 ? "" : "s"})`, address || "-", phone];
  } else if (kind === "ARRIVAL_REMINDER") {
    const maps = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([hotel.name, address].filter(Boolean).join(", "))}`;
    params = [name, hotel.name, day(b.checkIn), hotel.checkInTime, room, maps, phone];
  } else if (kind === "CHECKOUT_BILL") {
    let token = b.publicToken;
    if (!token) {
      token = newToken(16);
      await db.booking.update({ where: { id: b.id }, data: { publicToken: token } });
    }
    const bill = computeBill(b, readTax(hotel));
    const total = b.total != null ? Number(b.total) : bill.total;
    params = [hotel.name, name, b.billNumber ? `Bill ${b.billNumber}` : "Your bill", `${rs(total)}${bill.due > 0.5 ? ` (balance ${rs(bill.due)})` : ""}`, `${origin()}/hotel/bill/${token}`];
  } else {
    // Humara feedback page — 4-5★ wahan se Google review pe, 1-3★ sirf owner ko
    params = [hotel.name, name, await feedbackLink(b, origin())];
  }

  const row = await claim({ restaurantId: b.restaurantId, outletId: b.outletId, bookingId: b.id, kind, to });
  if (!row) return { sent: false, error: "Already sent" };
  return deliver(row.id, to, kind, params);
}

// API ka jawab jaane ke baad bhejo — guest ka kaam rukna nahi chahiye, galti chupchaap log
export function queueBookingWhatsApp(bookingId: string | null | undefined, kind: Exclude<WaKind, "OWNER_SUMMARY">) {
  if (!bookingId || !whatsappConfigured()) return;
  after(() => sendBookingWhatsApp(bookingId, kind).catch((e) => console.error("WhatsApp booking message error:", kind, e)));
}

// Owner ko raat ki summary (daily-report cron se) — din mein ek baar wahan pehle hi tay hai
export async function sendOwnerSummaryWhatsApp(restaurantId: string, outletId: string, title: string, dayKey: string, alerts: string[], lines: string[]) {
  if (!whatsappConfigured()) return { sent: false, error: "not configured" };
  const s = await allowed(restaurantId, "OWNER_SUMMARY");
  const to = waNumber(s?.ownerPhone);
  if (!s || !to) return { sent: false, error: "off" };
  const row = await claim({ restaurantId, outletId, kind: "OWNER_SUMMARY", to });
  if (!row) return { sent: false, error: "Already sent" };
  return deliver(row.id, to, "OWNER_SUMMARY", [title, day(new Date(`${dayKey}T00:00:00Z`)), alerts.length ? alerts.join(" · ") : "nothing, all good", lines.join(" · ")]);
}
