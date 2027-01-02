import { NextResponse } from "next/server";
import { z } from "zod";
import ExcelJS from "exceljs";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { jsonError, requireAuth } from "@/lib/api";
import { readRange } from "@/lib/hotel/date-range";
import { computeBill, dateKey, finalBill, money } from "@/lib/hotel";
import { TAX_SELECT, readTax } from "@/lib/hotel/tax";
import { canAccess } from "@/lib/permissions";
import { appOrigin, newToken } from "@/lib/hotel/requests";

// Bills page — view: final (check-out ho gaye) / running (ruke hue, abhi tak ka) / due (check-out ho gaya, paisa baaki)
// ?format=xlsx — wahi list Excel mein (din ki check-out report)
const IST = 5.5 * 3600_000;
const istKey = (d: Date) => new Date(d.getTime() + IST).toISOString().slice(0, 10);

export async function GET(request: Request) {
  try {
    const auth = await requireAuth("bills");
    if (auth.error) return auth.error;
    const { ctx } = auth;

    const url = new URL(request.url);
    const view = url.searchParams.get("view") || "final";
    const q = (url.searchParams.get("q") || "").trim().slice(0, 50);
    const range = readRange(url);
    const running = view === "running";

    const where: Prisma.BookingWhereInput = {
      outletId: ctx.outletId,
      status: running ? "CHECKED_IN" : "CHECKED_OUT",
      ...(q
        ? {
            OR: [
              { billNumber: { contains: q, mode: "insensitive" } },
              { bookingNumber: { contains: q, mode: "insensitive" } },
              { guest: { name: { contains: q, mode: "insensitive" } } },
              { guest: { phone: { contains: q } } },
              { room: { number: { equals: q, mode: "insensitive" } } },
            ],
          }
        : {}),
      // Final / baaki — check-out ke din se; ruke hue — jinka stay in dino mein chal raha
      ...(running
        ? { ...(range?.toDate ? { checkIn: { lte: range.toDate } } : {}), ...(range?.fromDate ? { checkOut: { gte: range.fromDate } } : {}) }
        : range
          ? { checkedOutAt: { ...(range.fromTime ? { gte: range.fromTime } : {}), ...(range.toTime ? { lte: range.toTime } : {}) } }
          : {}),
    };

    const [rows, hotel] = await Promise.all([
      db.booking.findMany({
        where,
        orderBy: running ? [{ checkIn: "asc" }] : [{ checkedOutAt: "desc" }],
        // Baaki wale purane bhi ho sakte hain — zyada lo, phir sirf baaki wale
        take: view === "due" ? 1000 : 300,
        include: {
          guest: { select: { name: true, phone: true } },
          room: { select: { number: true } },
          roomType: { select: { name: true } },
          charges: { select: { amount: true, gstPercent: true } },
          payments: { select: { amount: true } },
        },
      }),
      db.restaurant.findUnique({ where: { id: ctx.restaurantId }, select: TAX_SELECT }),
    ]);

    const tax = readTax(hotel);
    let bills = rows.map((b) => {
      const bill = finalBill(computeBill(b, tax), b);
      return {
        id: b.id,
        billNumber: b.billNumber,
        bookingNumber: b.bookingNumber,
        status: b.status,
        guestName: b.guest.name,
        guestPhone: b.guest.phone,
        roomNumber: b.room.number,
        roomType: b.roomType.name,
        checkIn: dateKey(b.checkIn),
        checkOut: dateKey(b.checkOut),
        // List mein din ka group — check-out ka din (IST), ruke hue ka check-in
        day: b.checkedOutAt ? istKey(b.checkedOutAt) : dateKey(b.checkIn),
        nights: bill.nights,
        total: bill.total,
        paid: bill.paid,
        due: bill.due,
        groupId: b.groupId,
      };
    });
    if (view === "due") bills = bills.filter((b) => b.due > 0.5).slice(0, 300);

    // Group (company) bill — inme se kisi room ka group bill bana ho
    const groupIds = Array.from(new Set(bills.map((b) => b.groupId).filter(Boolean) as string[]));
    const groups = !running && groupIds.length
      ? await db.bookingGroup.findMany({
          where: { id: { in: groupIds }, outletId: ctx.outletId, billNumber: { not: null } },
          select: { id: true, billNumber: true, groupNumber: true, name: true, companyName: true },
        })
      : [];

    const sum = (k: "total" | "paid" | "due") => money(bills.reduce((s, b) => s + (k === "due" ? Math.max(0, b.due) : b[k]), 0));

    if (url.searchParams.get("format") === "xlsx") {
      const title = running ? "Guests in house" : view === "due" ? "Payment due" : "Check-out report";
      const from = url.searchParams.get("from");
      const to = url.searchParams.get("to");
      const dates = range && from && to ? (from === to ? from : `${from} to ${to}`) : "All dates";
      const wb = new ExcelJS.Workbook();
      const ws = wb.addWorksheet(title);
      ws.addRow([`${title} — ${dates}`]).font = { bold: true, size: 14 };
      ws.addRow([]);
      ws.addRow(["S.No", running ? "Check-in" : "Checked out", "Bill no.", "Booking", "Guest", "Mobile", "Room", "Room type", "Check-in", "Check-out", "Nights", "Bill total", "Received", "Due"]).font = { bold: true };
      bills.forEach((b, i) => {
        ws.addRow([i + 1, b.day, b.billNumber ?? "Running", b.bookingNumber, b.guestName, b.guestPhone, b.roomNumber, b.roomType, b.checkIn, b.checkOut, b.nights, b.total, b.paid, Math.max(0, b.due)]);
      });
      ws.addRow(["", "", "", "", "Total", "", "", "", "", "", "", sum("total"), sum("paid"), sum("due")]).font = { bold: true };
      ws.columns.forEach((c, i) => {
        c.width = [6, 13, 11, 11, 24, 13, 7, 16, 12, 12, 8, 12, 12, 12][i] ?? 12;
      });
      ws.views = [{ state: "frozen", ySplit: 3 }];
      const buf = await wb.xlsx.writeBuffer();
      return new Response(buf as ArrayBuffer, {
        headers: {
          "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "Content-Disposition": `attachment; filename="${title.replace(/ /g, "-")}-${dates.replace(/ /g, "-")}.xlsx"`,
          "Cache-Control": "private, no-store",
        },
      });
    }
    return NextResponse.json({
      success: true,
      data: {
        bills,
        groups: groups.map((g) => ({ ...g, rooms: bills.filter((b) => b.groupId === g.id).length })),
        totals: { count: bills.length, total: sum("total"), paid: sum("paid"), due: sum("due") },
        // Accounts desk: bill dekh / print / bhej sakti hai, booking nahi khol sakti
        readOnly: !canAccess(ctx.role, "frontdesk"),
      },
    });
  } catch (error) {
    console.error("List bills error:", error);
    return jsonError("Something went wrong", 500);
  }
}

// Bill ka guest link (/hotel/bill/<token>) — copy karke kahin bhi bhejo
const linkSchema = z.object({ id: z.string().uuid() });

export async function POST(request: Request) {
  try {
    const auth = await requireAuth("bills");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const parsed = linkSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError("Invalid bill", 400);

    const b = await db.booking.findFirst({ where: { id: parsed.data.id, outletId: ctx.outletId }, select: { id: true, publicToken: true } });
    if (!b) return jsonError("Bill not found", 404);
    let token = b.publicToken;
    if (!token) {
      token = newToken(16);
      await db.booking.update({ where: { id: b.id }, data: { publicToken: token } });
    }
    return NextResponse.json({ success: true, data: { url: `${appOrigin(request)}/hotel/bill/${token}` } });
  } catch (error) {
    console.error("Bill link error:", error);
    return jsonError("Something went wrong", 500);
  }
}
