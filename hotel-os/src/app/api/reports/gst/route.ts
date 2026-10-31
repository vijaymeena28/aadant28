import ExcelJS from "exceljs";
import { db } from "@/lib/db";
import { jsonError, requireAuth } from "@/lib/api";
import { dateKey, nightsBetween } from "@/lib/hotel";
import { istDayEnd, istDayStart } from "@/lib/hotel/date-range";
import { reportRange } from "@/lib/hotel/reports";
import { half, readBreakup } from "@/lib/hotel/tax";

// GST Excel — in dino check-out hue har bill ki line (CA ke liye). Room (+ service charge) ka GST aur extras ka GST alag columns mein.
const fmtTime = (d: Date | null) => (d ? d.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" }) : "");

export async function GET(request: Request) {
  try {
    const auth = await requireAuth("reports");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const range = reportRange(new URL(request.url));
    if (!range) return jsonError("Choose valid dates (up to one year)", 400);

    const [hotel, bills] = await Promise.all([
      db.restaurant.findUnique({ where: { id: ctx.restaurantId }, select: { name: true, gstNumber: true } }),
      db.booking.findMany({
        where: { outletId: ctx.outletId, status: "CHECKED_OUT", checkedOutAt: { gte: istDayStart(range.from), lte: istDayEnd(range.to) } },
        orderBy: { checkedOutAt: "asc" },
        include: {
          guest: { select: { name: true, phone: true } },
          room: { select: { number: true } },
          roomType: { select: { name: true } },
          payments: { select: { amount: true } },
        },
      }),
    ]);

    const wb = new ExcelJS.Workbook();
    wb.creator = "AADANT28 Hotel";
    const ws = wb.addWorksheet("GST bills");
    ws.addRow([`${hotel?.name ?? ""} — GST report`]).font = { bold: true, size: 14 };
    ws.addRow([`GSTIN: ${hotel?.gstNumber || "—"}`, "", `From ${range.from} to ${range.to}`, "", "SAC 996311 (Accommodation)"]);
    ws.addRow([]);
    const head = ws.addRow([
      "Bill no", "Check-out", "Booking", "Guest", "Mobile", "Room", "Room type", "Check-in", "Nights", "Rate / night",
      "Room value", "Discount", "Service charge", "Taxable value", "GST %", "CGST", "SGST", "Room total",
      "Extras (without GST)", "Extras GST %", "Extras CGST", "Extras SGST", "Extras total", "Bill total", "Paid", "Balance",
    ]);
    head.font = { bold: true };
    head.eachCell((c) => {
      c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE8F3FE" } };
    });

    const sum = { room: 0, disc: 0, service: 0, taxable: 0, tax: 0, roomTotal: 0, extras: 0, extrasTax: 0, extrasTotal: 0, total: 0, paid: 0 };
    for (const b of bills) {
      const room = Number(b.roomCharges ?? 0);
      const disc = Number(b.discount ?? 0);
      const br = readBreakup(b.taxBreakup, Number(b.extraCharges ?? 0));
      const taxable = room - disc + br.roomService;
      const taxAmt = Number(b.taxAmount ?? 0);
      const extras = br.extrasBase + br.extrasService;
      const total = Number(b.total ?? 0);
      const paid = b.payments.reduce((s, p) => s + Number(p.amount), 0);
      ws.addRow([
        b.billNumber ?? "", fmtTime(b.checkedOutAt), b.bookingNumber, b.guest.name, b.guest.phone, b.room.number, b.roomType.name,
        dateKey(b.checkIn), nightsBetween(b.checkIn, b.checkOut), Number(b.ratePerNight),
        room, disc, br.roomService, taxable, Number(b.taxPercent ?? 0), half(taxAmt), taxAmt - half(taxAmt), taxable + taxAmt,
        extras, br.extrasTaxPercent, half(br.extrasTax), br.extrasTax - half(br.extrasTax), extras + br.extrasTax,
        total, paid, Math.round((total - paid) * 100) / 100,
      ]);
      sum.room += room;
      sum.disc += disc;
      sum.service += br.roomService;
      sum.taxable += taxable;
      sum.tax += taxAmt;
      sum.roomTotal += taxable + taxAmt;
      sum.extras += extras;
      sum.extrasTax += br.extrasTax;
      sum.extrasTotal += extras + br.extrasTax;
      sum.total += total;
      sum.paid += paid;
    }
    const totalRow = ws.addRow([
      "TOTAL", "", "", `${bills.length} bills`, "", "", "", "", "", "",
      sum.room, sum.disc, sum.service, sum.taxable, "", half(sum.tax), sum.tax - half(sum.tax), sum.roomTotal,
      sum.extras, "", half(sum.extrasTax), sum.extrasTax - half(sum.extrasTax), sum.extrasTotal,
      sum.total, sum.paid, Math.round((sum.total - sum.paid) * 100) / 100,
    ]);
    totalRow.font = { bold: true };

    ws.columns.forEach((col, i) => {
      col.width = [10, 20, 10, 20, 13, 7, 16, 11, 7, 11, 11, 10, 12, 12, 7, 10, 10, 12, 14, 9, 10, 10, 12, 12, 11, 10][i] ?? 12;
      if (i >= 9) col.numFmt = "#,##0.00";
    });
    ws.getColumn(9).numFmt = "0";
    ws.getColumn(15).numFmt = "0.##";
    ws.getColumn(20).numFmt = "0.##";
    ws.views = [{ state: "frozen", ySplit: 4 }];

    const buf = await wb.xlsx.writeBuffer();
    return new Response(buf as ArrayBuffer, {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="GST-${range.from}-to-${range.to}.xlsx"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    console.error("GST excel error:", error);
    return jsonError("Something went wrong", 500);
  }
}
