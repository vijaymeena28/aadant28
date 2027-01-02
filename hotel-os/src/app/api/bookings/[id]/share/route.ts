import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { jsonError, requireAuth } from "@/lib/api";
import { computeBill, dateKey, nightsBetween } from "@/lib/hotel";
import { TAX_SELECT, readTax } from "@/lib/hotel/tax";
import { appOrigin, newToken } from "@/lib/hotel/requests";
import { checkinLink, feedbackLink } from "@/lib/hotel/feedback";

// WhatsApp message (free tareeka) — HO ke phone pe WhatsApp khulta hai, message pehle se likha, bas "Send".
// ?kind=confirm | reminder | welcome | bill | review
// Kholte hi whatsapp_messages mein "MANUAL" likh dete hain — "Aaj ke WhatsApp" list se hat jaaye, auto WhatsApp dobara na bheje
const KINDS = ["confirm", "reminder", "welcome", "bill", "review"] as const;
type Kind = (typeof KINDS)[number];
const LOG_KIND: Record<Kind, string> = { confirm: "BOOKING_CONFIRM", reminder: "ARRIVAL_REMINDER", welcome: "WELCOME", bill: "CHECKOUT_BILL", review: "REVIEW_REQUEST" };

const day = (d: Date) => new Date(`${dateKey(d)}T00:00:00Z`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const rs = (n: number) => `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const kind = new URL(request.url).searchParams.get("kind") as Kind;
    // Bill bhejna Accounts desk bhi kar sakti hai; baaki message sirf front desk
    const auth = await requireAuth(kind === "bill" ? "bills" : "frontdesk");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const { id } = await params;
    if (!KINDS.includes(kind)) return jsonError("Unknown message", 400);

    const b = await db.booking.findFirst({
      where: { id, outletId: ctx.outletId },
      include: {
        guest: { select: { name: true, phone: true } },
        room: { select: { number: true, qrToken: true } },
        roomType: { select: { name: true } },
        charges: { select: { amount: true, gstPercent: true } },
        payments: { select: { amount: true } },
        outlet: { select: { address: true, city: true, phone: true } },
      },
    });
    if (!b) return jsonError("Booking not found", 404);
    const [hotel, info] = await Promise.all([
      db.restaurant.findUnique({ where: { id: ctx.restaurantId }, select: { name: true, address: true, city: true, phone: true, checkInTime: true, checkOutTime: true, ...TAX_SELECT } }),
      db.guestInfo.findUnique({ where: { outletId: ctx.outletId } }),
    ]);
    if (!hotel) return jsonError("Hotel not found", 404);

    const origin = appOrigin(request);
    const name = b.guest.name.split(" ")[0];
    const phone = info?.receptionPhone || b.outlet.phone || hotel.phone || "";
    const address = [b.outlet.address || hotel.address, b.outlet.city || hotel.city].filter(Boolean).join(", ");
    const nights = nightsBetween(b.checkIn, b.checkOut);
    // Group booking — ek message mein saare rooms
    const groupRooms = b.groupId ? await db.booking.findMany({ where: { groupId: b.groupId, status: { notIn: ["CANCELLED", "NO_SHOW"] } }, select: { room: { select: { number: true } } } }) : [];
    const roomText = groupRooms.length > 1 ? `${groupRooms.length} rooms (${groupRooms.map((g) => g.room.number).join(", ")})` : `${b.room.number} (${b.roomType.name})`;
    let text = "";
    // Pre check-in abhi baaki — confirm / reminder mein link
    const precheck = b.status === "RESERVED" && !b.preCheckinAt ? await checkinLink(b, origin) : null;

    if (kind === "confirm") {
      text = [
        `Namaste ${name},`,
        `Your booking at *${hotel.name}* is confirmed.`,
        ``,
        `Booking: ${b.bookingNumber}`,
        `Room: ${roomText}`,
        `Check-in: ${day(b.checkIn)}, from ${hotel.checkInTime}`,
        `Check-out: ${day(b.checkOut)}, by ${hotel.checkOutTime} (${nights} night${nights === 1 ? "" : "s"})`,
        address ? `Address: ${address}` : "",
        phone ? `Reception: ${phone}` : "",
        precheck ? `` : "",
        precheck ? `Save time at the reception — check in online: ${precheck}` : "",
        ``,
        `See you soon!`,
      ].filter((l, i, a) => l !== "" || a[i - 1] !== "").join("\n");
    } else if (kind === "reminder") {
      const maps = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([hotel.name, address].filter(Boolean).join(", "))}`;
      text = [
        `Namaste ${name},`,
        `We look forward to welcoming you at *${hotel.name}* tomorrow, ${day(b.checkIn)}.`,
        ``,
        `Check-in from ${hotel.checkInTime}. Room: ${roomText}`,
        `Directions: ${maps}`,
        phone ? `Reception: ${phone}` : "",
        precheck ? `Check in online now and skip the paperwork: ${precheck}` : "",
      ].filter((l, i, a) => l !== "" || a[i - 1] !== "").join("\n");
    } else if (kind === "welcome") {
      const roomLink = b.room.qrToken ? `${origin}/hotel/b/${b.room.qrToken}` : null;
      text = [
        `Welcome to *${hotel.name}*, ${name}! Your room is ${b.room.number}.`,
        roomLink ? `Order food, ask for free items, call staff or see your bill here: ${roomLink}` : "",
        info?.wifiName ? `WiFi: ${info.wifiName}${info.wifiPassword ? ` · Password: ${info.wifiPassword}` : ""}` : "",
        `Check-out: ${day(b.checkOut)}, by ${hotel.checkOutTime}.`,
        phone ? `Need anything? Call ${phone}.` : "",
      ].filter(Boolean).join("\n");
    } else if (kind === "bill") {
      let token = b.publicToken;
      if (!token) {
        token = newToken(16);
        await db.booking.update({ where: { id: b.id }, data: { publicToken: token } });
      }
      const bill = computeBill(b, readTax(hotel));
      const total = b.total != null ? Number(b.total) : bill.total;
      text = [
        `Thank you for staying at *${hotel.name}*, ${name}.`,
        `${b.billNumber ? `Bill ${b.billNumber}` : "Your bill"}: ${rs(total)}${bill.due > 0.5 ? ` (balance ${rs(bill.due)})` : ""}`,
        `View / download: ${origin}/hotel/bill/${token}`,
      ].join("\n");
    } else {
      // Pehle humara feedback page — achhi rating pe wahi Google review pe bhejta hai, buri sirf owner ko
      text = [`Hope you enjoyed your stay at *${hotel.name}*, ${name}!`, `How was your stay? Please rate us here (takes 10 seconds):`, await feedbackLink(b, origin), `Thank you 🙏`].join("\n");
    }

    // Pehli baar hi likho (unique bookingId + kind); dobara bhejna ho toh bhi chale
    if (!(await db.whatsAppMessage.findFirst({ where: { bookingId: b.id, kind: LOG_KIND[kind] }, select: { id: true } }))) {
      await db.whatsAppMessage
        .create({ data: { restaurantId: ctx.restaurantId, outletId: ctx.outletId, bookingId: b.id, kind: LOG_KIND[kind], to: b.guest.phone, status: "MANUAL" } })
        .catch(() => {});
    }
    return NextResponse.json({ success: true, data: { phone: b.guest.phone, text } });
  } catch (error) {
    console.error("Share message error:", error);
    return jsonError("Something went wrong", 500);
  }
}
