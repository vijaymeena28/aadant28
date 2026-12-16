import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { jsonError, requireAuth } from "@/lib/api";
import { reportRange } from "@/lib/hotel/reports";
import { hourlySetting, viewsOf } from "@/lib/hotel/hourly";
import { durLabel, hoursLabel, istAt, istDayKey } from "@/lib/hotel/hourly-calc";

// Reports page ka "Hourly stays" hissa — din ke hisaab se, har room mein kitni baar diya gaya, kab-kab, kisko, kitne ka.
// ?from=YYYY-MM-DD&to=YYYY-MM-DD (IST, khaali = is mahine). Stay us din gina jaata hai jis din guest aaya (start).
const money = (n: number) => Math.round(n * 100) / 100;
const STATUS: Record<string, string> = { RESERVED: "Upcoming", CHECKED_IN: "In house", CHECKED_OUT: "Checked out" };

export async function GET(request: Request) {
  try {
    const auth = await requireAuth("reports");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const range = reportRange(new URL(request.url));
    if (!range) return jsonError("Choose valid dates (up to one year)", 400);

    const [setting, rows] = await Promise.all([
      hourlySetting(ctx.outletId),
      db.hourlyStay.findMany({
        where: {
          outletId: ctx.outletId,
          status: { in: ["RESERVED", "CHECKED_IN", "CHECKED_OUT"] },
          startAt: { gte: istAt(range.from, "00:00"), lt: new Date(istAt(range.to, "00:00").getTime() + 86_400_000) },
        },
        include: { payments: true },
        orderBy: { startAt: "asc" },
      }),
    ]);
    const stays = await viewsOf(rows);

    type Item = { stayNumber: string; guest: string; start: string; end: string; length: string; status: string; amount: number; bill: number };
    type RoomDay = { roomId: string; roomNumber: string; roomType: string; items: Item[]; income: number };
    const days = new Map<string, Map<string, RoomDay>>();
    for (const s of stays) {
      const day = istDayKey(s.start);
      const out = s.status === "CHECKED_OUT" && s.checkedOutAt;
      const from = s.checkedInAt ?? s.start;
      const to = out ? s.checkedOutAt! : s.end;
      // Kamai (GST ke bina) — check-out hua toh bill ka kiraya, andar hai toh booked kiraya, aane wala abhi 0
      const amount = s.status === "CHECKED_OUT" ? money((s.roomCharges ?? s.rate) - s.discount) : s.status === "CHECKED_IN" ? s.rate : 0;
      const rooms = days.get(day) ?? new Map<string, RoomDay>();
      days.set(day, rooms);
      const r = rooms.get(s.roomId) ?? { roomId: s.roomId, roomNumber: s.roomNumber, roomType: s.roomType, items: [], income: 0 };
      rooms.set(s.roomId, r);
      r.items.push({
        stayNumber: s.stayNumber,
        guest: s.guestName,
        start: from,
        end: to,
        length: out ? durLabel((Date.parse(to) - Date.parse(from)) / 60_000) : hoursLabel(s.hours),
        status: STATUS[s.status] ?? s.status,
        amount,
        bill: s.total ?? 0,
      });
      r.income = money(r.income + amount);
    }

    const list = [...days.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([day, rooms]) => {
        const roomList = [...rooms.values()].sort((a, b) => a.roomNumber.localeCompare(b.roomNumber, undefined, { numeric: true }));
        const all = roomList.flatMap((r) => r.items);
        return {
          day,
          stays: all.length,
          rooms: roomList.length,
          // Ek hi din mein 2 ya zyada baar diye gaye rooms
          multi: roomList.filter((r) => r.items.length > 1).length,
          income: money(roomList.reduce((sum, r) => sum + r.income, 0)),
          billed: money(all.reduce((sum, i) => sum + i.bill, 0)),
          roomList,
        };
      });

    const billedRows = stays.filter((s) => s.status === "CHECKED_OUT");
    return NextResponse.json({
      success: true,
      data: {
        from: range.from,
        to: range.to,
        enabled: setting.enabled,
        totals: {
          stays: stays.length,
          roomDays: list.reduce((sum, d) => sum + d.rooms, 0),
          multi: list.reduce((sum, d) => sum + d.multi, 0),
          income: money(list.reduce((sum, d) => sum + d.income, 0)),
          gst: money(billedRows.reduce((sum, s) => sum + (s.taxAmount ?? 0), 0)),
          billed: money(billedRows.reduce((sum, s) => sum + (s.total ?? 0), 0)),
          bills: billedRows.length,
        },
        days: list,
      },
    });
  } catch (error) {
    console.error("Hourly report error:", error);
    return jsonError("Something went wrong", 500);
  }
}
