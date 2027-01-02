import ExcelJS from "exceljs";
import { db } from "@/lib/db";
import { computeBill, dateKey, finalBill } from "@/lib/hotel";
import { TAX_SELECT, readTax } from "@/lib/hotel/tax";
import { istDayEnd, istDayStart } from "@/lib/hotel/date-range";
import { sourceLabel } from "@/lib/hotel/reports";

// "Download your data" — hotel owner ka poora data ek Excel mein.
// Bookings (check-in in dino mein), payments / charges (in dino mein), guests, rooms, stock (poore).
// Guest ka ID number sirf aakhri 4 ank — file WhatsApp / email pe ghoomti hai, poora Aadhaar leak na ho.

const fmt = (d: Date | null | undefined) =>
  d ? d.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" }) : "";
const num = (v: unknown) => Number(v ?? 0);
const maskId = (v: string | null) => {
  const s = (v ?? "").replace(/\s/g, "");
  return s ? (s.length > 4 ? `XXXX-${s.slice(-4)}` : "XXXX") : "";
};

const STATUS: Record<string, string> = { RESERVED: "Reserved", CHECKED_IN: "Checked in", CHECKED_OUT: "Checked out", CANCELLED: "Cancelled", NO_SHOW: "No-show" };
const ROOM_STATUS: Record<string, string> = { AVAILABLE: "Available", OCCUPIED: "Occupied", CLEANING: "Cleaning", MAINTENANCE: "Maintenance" };

export async function buildHotelExport(restaurantId: string, outletId: string, from: string, to: string) {
  const fromDate = new Date(`${from}T00:00:00Z`);
  const toDate = new Date(`${to}T00:00:00Z`);
  const start = istDayStart(from);
  const end = istDayEnd(to);

  const [hotel, outlet, bookings, payments, charges, guests, rooms, stock] = await Promise.all([
    db.restaurant.findUnique({ where: { id: restaurantId }, select: { name: true, ...TAX_SELECT } }),
    db.outlet.findUnique({ where: { id: outletId }, select: { name: true } }),
    db.booking.findMany({
      where: { outletId, checkIn: { gte: fromDate, lte: toDate } },
      orderBy: [{ checkIn: "asc" }, { bookingNumber: "asc" }],
      include: {
        guest: { select: { name: true, phone: true } },
        room: { select: { number: true } },
        roomType: { select: { name: true } },
        charges: { select: { amount: true, gstPercent: true } },
        payments: { select: { amount: true } },
      },
    }),
    db.bookingPayment.findMany({
      where: { booking: { outletId }, createdAt: { gte: start, lte: end } },
      orderBy: { createdAt: "asc" },
      include: { booking: { select: { bookingNumber: true, guest: { select: { name: true } }, room: { select: { number: true } } } } },
    }),
    db.bookingCharge.findMany({
      where: { booking: { outletId }, createdAt: { gte: start, lte: end } },
      orderBy: { createdAt: "asc" },
      include: { booking: { select: { bookingNumber: true, guest: { select: { name: true } }, room: { select: { number: true } } } } },
    }),
    db.guest.findMany({
      where: { restaurantId },
      orderBy: { createdAt: "asc" },
      include: { bookings: { where: { status: { not: "CANCELLED" } }, select: { checkIn: true } } },
    }),
    db.room.findMany({
      where: { outletId },
      orderBy: [{ floor: "asc" }, { number: "asc" }],
      include: { roomType: { select: { name: true, baseRate: true, weekendRate: true, maxAdults: true } } },
    }),
    db.hotelStock.findMany({ where: { outletId }, orderBy: { name: "asc" } }),
  ]);

  const wb = new ExcelJS.Workbook();
  wb.creator = "AADANT28 Hotel";
  const money = '"₹"#,##0.00';
  const sheet = (name: string, columns: Partial<ExcelJS.Column>[]) => {
    const ws = wb.addWorksheet(name);
    ws.columns = columns;
    const row = ws.getRow(1);
    row.font = { bold: true, color: { argb: "FFFFFFFF" } };
    row.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F2E57" } };
    ws.views = [{ state: "frozen", ySplit: 1 }];
    return ws;
  };

  const about = wb.addWorksheet("About");
  about.columns = [{ width: 28 }, { width: 52 }];
  [
    ["Hotel", hotel?.name ?? ""],
    ["Branch", outlet?.name ?? ""],
    ["Bookings (check-in) from", `${from} to ${to}`],
    ["Downloaded on", fmt(new Date())],
    [],
    ["Bookings", `${bookings.length} bookings`],
    ["Payments", `${payments.length} payments received in these dates`],
    ["Charges", `${charges.length} food / laundry / other charges in these dates`],
    ["Guests", `${guests.length} guests (all branches)`],
    ["Rooms", `${rooms.length} rooms`],
    ["Stock", `${stock.length} items`],
    [],
    ["Note", "Guest ID numbers show only the last 4 digits, so this file is safe to share with your CA."],
  ].forEach((r, i) => {
    const row = about.addRow(r);
    if (i < 4) row.getCell(1).font = { bold: true };
  });
  about.getCell("A1").font = { bold: true, size: 13 };

  // 1. Bookings — bill: check-out hua toh wahi jo bana, warna abhi tak ka hisaab
  const b = sheet("Bookings", [
    { header: "Booking", key: "no", width: 11 },
    { header: "Bill no", key: "bill", width: 11 },
    { header: "Guest", key: "guest", width: 22 },
    { header: "Mobile", key: "phone", width: 13 },
    { header: "Room", key: "room", width: 8 },
    { header: "Room type", key: "type", width: 16 },
    { header: "Check-in", key: "in", width: 12 },
    { header: "Check-out", key: "out", width: 12 },
    { header: "Nights", key: "nights", width: 8 },
    { header: "Adults", key: "adults", width: 8 },
    { header: "Children", key: "kids", width: 9 },
    { header: "Status", key: "status", width: 12 },
    { header: "Source", key: "source", width: 12 },
    { header: "Room charges", key: "roomc", width: 14, style: { numFmt: money } },
    { header: "Discount", key: "disc", width: 11, style: { numFmt: money } },
    { header: "Service charge", key: "service", width: 13, style: { numFmt: money } },
    { header: "GST", key: "tax", width: 11, style: { numFmt: money } },
    { header: "Extra charges", key: "extra", width: 13, style: { numFmt: money } },
    { header: "Total", key: "total", width: 13, style: { numFmt: money } },
    { header: "Paid", key: "paid", width: 12, style: { numFmt: money } },
    { header: "Balance", key: "due", width: 12, style: { numFmt: money } },
    { header: "Checked in at", key: "cin", width: 20 },
    { header: "Checked out at", key: "cout", width: 20 },
    { header: "Notes", key: "notes", width: 28 },
  ]);
  const tax = readTax(hotel);
  for (const x of bookings) {
    const bill = finalBill(computeBill(x, tax), x);
    const paid = bill.paid;
    const total = x.status === "CANCELLED" || x.status === "NO_SHOW" ? 0 : bill.total;
    b.addRow({
      no: x.bookingNumber,
      bill: x.billNumber ?? "",
      guest: x.guest.name,
      phone: x.guest.phone,
      room: x.room.number,
      type: x.roomType.name,
      in: dateKey(x.checkIn),
      out: dateKey(x.checkOut),
      nights: bill.nights,
      adults: x.adults,
      kids: x.children,
      status: STATUS[x.status] ?? x.status,
      source: sourceLabel(x.source),
      roomc: bill.roomCharges,
      disc: bill.discount,
      service: bill.roomService + bill.extrasService,
      tax: bill.taxAmount + bill.extrasTax,
      extra: bill.extraCharges,
      total,
      paid,
      due: Math.round((total - paid) * 100) / 100,
      cin: fmt(x.checkedInAt),
      cout: fmt(x.checkedOutAt),
      notes: [x.notes, x.cancelReason ? `Cancelled: ${x.cancelReason}` : null].filter(Boolean).join(" · "),
    });
  }

  // 2. Payments
  const p = sheet("Payments", [
    { header: "Date", key: "date", width: 20 },
    { header: "Booking", key: "no", width: 11 },
    { header: "Guest", key: "guest", width: 22 },
    { header: "Room", key: "room", width: 8 },
    { header: "Amount", key: "amount", width: 12, style: { numFmt: money } },
    { header: "Method", key: "method", width: 10 },
    { header: "Note", key: "note", width: 28 },
  ]);
  for (const x of payments) {
    p.addRow({ date: fmt(x.createdAt), no: x.booking.bookingNumber, guest: x.booking.guest.name, room: x.booking.room.number, amount: num(x.amount), method: x.method, note: x.note ?? "" });
  }

  // 3. Room service / laundry / other charges
  const c = sheet("Charges", [
    { header: "Date", key: "date", width: 20 },
    { header: "Booking", key: "no", width: 11 },
    { header: "Guest", key: "guest", width: 22 },
    { header: "Room", key: "room", width: 8 },
    { header: "Item", key: "item", width: 34 },
    { header: "Amount", key: "amount", width: 12, style: { numFmt: money } },
  ]);
  for (const x of charges) {
    c.addRow({ date: fmt(x.createdAt), no: x.booking.bookingNumber, guest: x.booking.guest.name, room: x.booking.room.number, item: x.description, amount: num(x.amount) });
  }

  // 4. Guests
  const g = sheet("Guests", [
    { header: "Name", key: "name", width: 22 },
    { header: "Mobile", key: "phone", width: 13 },
    { header: "Email", key: "email", width: 24 },
    { header: "Address", key: "addr", width: 30 },
    { header: "ID type", key: "idType", width: 10 },
    { header: "ID number", key: "idNo", width: 12 },
    { header: "Foreign guest", key: "foreign", width: 13 },
    { header: "Stays", key: "stays", width: 7 },
    { header: "Last stay", key: "last", width: 12 },
    { header: "Added on", key: "added", width: 12 },
  ]);
  for (const x of guests) {
    const last = x.bookings.reduce<Date | null>((a, bk) => (!a || bk.checkIn > a ? bk.checkIn : a), null);
    g.addRow({
      name: x.name,
      phone: x.phone,
      email: x.email ?? "",
      addr: x.address ?? "",
      idType: x.idType ?? "",
      idNo: maskId(x.idNumber),
      foreign: x.foreignInfo ? "Yes" : "",
      stays: x.bookings.length,
      last: last ? dateKey(last) : "",
      added: dateKey(x.createdAt),
    });
  }

  // 5. Rooms
  const r = sheet("Rooms", [
    { header: "Room", key: "no", width: 8 },
    { header: "Floor", key: "floor", width: 8 },
    { header: "Room type", key: "type", width: 18 },
    { header: "Rate / night", key: "rate", width: 13, style: { numFmt: money } },
    { header: "Weekend rate", key: "wk", width: 13, style: { numFmt: money } },
    { header: "Max adults", key: "max", width: 10 },
    { header: "Status", key: "status", width: 12 },
    { header: "Active", key: "active", width: 8 },
    { header: "Note", key: "note", width: 24 },
  ]);
  for (const x of rooms) {
    r.addRow({
      no: x.number,
      floor: x.floor ?? "",
      type: x.roomType.name,
      rate: num(x.roomType.baseRate),
      wk: x.roomType.weekendRate == null ? null : num(x.roomType.weekendRate),
      max: x.roomType.maxAdults,
      status: ROOM_STATUS[x.status] ?? x.status,
      active: x.isActive ? "Yes" : "No",
      note: x.note ?? "",
    });
  }

  // 6. Stock (towel, soap waghera)
  const s = sheet("Stock", [
    { header: "Item", key: "name", width: 24 },
    { header: "Unit", key: "unit", width: 8 },
    { header: "In stock", key: "qty", width: 10 },
    { header: "Low stock alert at", key: "low", width: 17 },
    { header: "Active", key: "active", width: 8 },
  ]);
  for (const x of stock) s.addRow({ name: x.name, unit: x.unit, qty: num(x.quantity), low: num(x.lowAt), active: x.isActive ? "Yes" : "No" });

  return { buffer: await wb.xlsx.writeBuffer(), name: hotel?.name ?? "hotel" };
}
