import { NextResponse } from "next/server";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { jsonError, requireAuth } from "@/lib/api";
import { readRange } from "@/lib/hotel/date-range";
import { computeBill, dateKey, finalBill, money } from "@/lib/hotel";
import { TAX_SELECT, readTax } from "@/lib/hotel/tax";
import { appOrigin, newToken } from "@/lib/hotel/requests";

// Bills page — view: final (check-out ho gaye) / running (ruke hue, abhi tak ka) / due (check-out ho gaya, paisa baaki)
const IST = 5.5 * 3600_000;
const istKey = (d: Date) => new Date(d.getTime() + IST).toISOString().slice(0, 10);

export async function GET(request: Request) {
  try {
    const auth = await requireAuth("frontdesk");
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
          charges: { select: { amount: true } },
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
    return NextResponse.json({
      success: true,
      data: {
        bills,
        groups: groups.map((g) => ({ ...g, rooms: bills.filter((b) => b.groupId === g.id).length })),
        totals: { count: bills.length, total: sum("total"), paid: sum("paid"), due: sum("due") },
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
    const auth = await requireAuth("frontdesk");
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
