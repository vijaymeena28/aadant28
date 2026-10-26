import { NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { db } from "@/lib/db";
import { jsonError, requireAuth } from "@/lib/api";
import { istDayEnd, istDayStart } from "@/lib/hotel/date-range";
import { reportRange } from "@/lib/hotel/reports";
import { readOtherGuests } from "@/lib/hotel/other-guests";

// Guest register (hotel register / police ke liye) — in dino check-in hue saare guest. ?format=xlsx — Excel
const ID_LABEL: Record<string, string> = { AADHAAR: "Aadhaar", DL: "Driving licence", PASSPORT: "Passport", VOTER: "Voter ID", OTHER: "Other" };
const fmt = (d: Date | null) => (d ? d.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" }) : "");

type Foreign = { nationality?: string; passportNo?: string; visaNo?: string } | null;

export async function GET(request: Request) {
  try {
    const auth = await requireAuth("reports");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const url = new URL(request.url);
    const range = reportRange(url);
    if (!range) return jsonError("Choose valid dates (up to one year)", 400);

    const stays = await db.booking.findMany({
      where: { outletId: ctx.outletId, checkedInAt: { gte: istDayStart(range.from), lte: istDayEnd(range.to) } },
      orderBy: { checkedInAt: "asc" },
      select: {
        id: true,
        bookingNumber: true,
        checkedInAt: true,
        checkedOutAt: true,
        adults: true,
        children: true,
        otherGuests: true,
        room: { select: { number: true } },
        guest: { select: { name: true, phone: true, address: true, idType: true, idNumber: true, foreignInfo: true } },
      },
    });
    const rows = stays.map((s, i) => {
      const f = s.guest.foreignInfo as Foreign;
      return {
        no: i + 1,
        bookingId: s.id,
        bookingNumber: s.bookingNumber,
        checkedIn: fmt(s.checkedInAt),
        checkedOut: fmt(s.checkedOutAt),
        name: s.guest.name,
        phone: s.guest.phone,
        address: s.guest.address ?? "",
        idType: ID_LABEL[s.guest.idType ?? ""] ?? s.guest.idType ?? "",
        idNumber: s.guest.idNumber ?? "",
        nationality: f?.nationality || "Indian",
        foreign: !!f?.nationality,
        passportNo: f?.passportNo ?? "",
        visaNo: f?.visaNo ?? "",
        room: s.room.number,
        guests: `${s.adults}${s.children ? ` + ${s.children}` : ""}`,
        // "Ravi Kumar (Aadhaar 1234 5678 9012); ..."
        otherGuests: readOtherGuests(s.otherGuests)
          .map((g) => `${g.name}${g.child ? " (child)" : ""}${g.idNumber ? ` (${ID_LABEL[g.idType] ?? g.idType} ${g.idNumber})` : ""}`)
          .join("; "),
      };
    });

    if (url.searchParams.get("format") !== "xlsx") return NextResponse.json({ success: true, data: { ...range, rows } });

    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("Guest register");
    ws.addRow([`Guest register — ${range.from} to ${range.to}`]).font = { bold: true, size: 14 };
    ws.addRow([]);
    const head = ws.addRow(["S.No", "Check-in", "Check-out", "Name", "Mobile", "Address", "ID type", "ID number", "Nationality", "Passport", "Visa", "Room", "Guests", "Other guests", "Booking"]);
    head.font = { bold: true };
    for (const r of rows) {
      ws.addRow([r.no, r.checkedIn, r.checkedOut, r.name, r.phone, r.address, r.idType, r.idNumber, r.nationality, r.passportNo, r.visaNo, r.room, r.guests, r.otherGuests, r.bookingNumber]);
    }
    ws.columns.forEach((c, i) => {
      c.width = [6, 20, 20, 22, 13, 30, 14, 18, 12, 14, 14, 7, 8, 40, 10][i] ?? 12;
    });
    ws.views = [{ state: "frozen", ySplit: 3 }];
    const buf = await wb.xlsx.writeBuffer();
    return new Response(buf as ArrayBuffer, {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="Guest-register-${range.from}-to-${range.to}.xlsx"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    console.error("Guest register error:", error);
    return jsonError("Something went wrong", 500);
  }
}
