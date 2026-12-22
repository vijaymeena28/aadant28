import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { jsonError, requireAuth } from "@/lib/api";
import { dateKey, money, today } from "@/lib/hotel";
import { hotelReport } from "@/lib/hotel/reports";

// Saari properties ek screen par — aaj ke bhare room, aane/jaane wale, aaj aur is mahine ki kamai.
// Ek hi property wala staff (outletLocked) sirf apni dekhta hai.
export async function GET() {
  try {
    const auth = await requireAuth("reports");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const now = today();
    const key = dateKey(now);
    const monthFrom = `${key.slice(0, 8)}01`;

    const outlets = await db.outlet.findMany({
      where: { restaurantId: ctx.restaurantId, isActive: true, ...(ctx.outletLocked ? { id: ctx.outletId } : {}) },
      orderBy: { createdAt: "asc" },
      select: { id: true, name: true, city: true },
    });

    type Row = {
      id: string; name: string; city: string | null; rooms: number; occupied: number; occupancy: number; arrivals: number; departures: number;
      todayIncome: number; todayReceived: number; monthIncome: number; monthOccupancy: number; pendingDue: number; requests: number; service: number; tickets: number;
    };
    // Sab properties ek saath (pehle ek ke baad ek)
    const rows: Row[] = await Promise.all(outlets.map(async (o): Promise<Row> => {
      const [todayR, monthR, arrivals, departures, requests, service, tickets] = await Promise.all([
        hotelReport(o.id, { from: key, to: key }),
        hotelReport(o.id, { from: monthFrom, to: key }),
        db.booking.count({ where: { outletId: o.id, status: "RESERVED", checkIn: { lte: now } } }),
        db.booking.count({ where: { outletId: o.id, status: "CHECKED_IN", checkOut: { lte: now } } }),
        db.bookingRequest.count({ where: { outletId: o.id, status: "PENDING", holdUntil: null } }),
        db.serviceRequest.count({ where: { outletId: o.id, status: { in: ["NEW", "ACCEPTED"] } } }),
        db.maintenanceTicket.count({ where: { outletId: o.id, status: { in: ["OPEN", "IN_PROGRESS"] } } }),
      ]);
      return {
        id: o.id,
        name: o.name,
        city: o.city,
        rooms: todayR.rooms,
        occupied: todayR.daily[0]?.occupied ?? 0,
        occupancy: todayR.daily[0]?.occupancy ?? 0,
        arrivals,
        departures,
        todayIncome: todayR.total,
        todayReceived: todayR.received,
        monthIncome: monthR.total,
        monthOccupancy: monthR.occupancy,
        pendingDue: monthR.pendingDue,
        requests,
        service,
        tickets,
      };
    }));
    const sum = (k: "rooms" | "occupied" | "arrivals" | "departures" | "todayIncome" | "todayReceived" | "monthIncome" | "requests" | "service" | "tickets") =>
      rows.reduce((s, r) => s + r[k], 0);
    const rooms = sum("rooms");
    return NextResponse.json({
      success: true,
      data: {
        today: key,
        current: ctx.outletId,
        properties: rows,
        total: {
          rooms,
          occupied: sum("occupied"),
          occupancy: rooms ? Math.round((sum("occupied") / rooms) * 100) : 0,
          arrivals: sum("arrivals"),
          departures: sum("departures"),
          todayIncome: money(sum("todayIncome")),
          todayReceived: money(sum("todayReceived")),
          monthIncome: money(sum("monthIncome")),
          requests: sum("requests"),
          service: sum("service"),
          tickets: sum("tickets"),
        },
      },
    });
  } catch (error) {
    console.error("Overview error:", error);
    return jsonError("Something went wrong", 500);
  }
}
