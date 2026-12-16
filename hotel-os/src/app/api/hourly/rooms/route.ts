import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { jsonError, requireAuth } from "@/lib/api";
import { parseDateKey } from "@/lib/hotel";
import { hourlyBusy } from "@/lib/hotel/hourly-clash";
import { istAt } from "@/lib/hotel/hourly-calc";

// Ghante wale stay ke form ki room list — is samay kaunse rooms khaali, aur jo nahi woh kyun
// ?walkIn=1&hours=4  ya  ?date=2026-12-17&time=19:00&hours=4  (&exclude=<stayId> — apna stay na gine)
export async function GET(request: Request) {
  try {
    const auth = await requireAuth("frontdesk");
    if (auth.error) return auth.error;
    const { ctx } = auth;

    const url = new URL(request.url);
    const hours = Number(url.searchParams.get("hours"));
    if (!Number.isInteger(hours) || hours < 1 || hours > 24) return jsonError("Choose 1 to 24 hours", 400);
    const now = new Date();
    let start = now;
    if (url.searchParams.get("walkIn") !== "1") {
      const date = url.searchParams.get("date") || "";
      const time = url.searchParams.get("time") || "";
      if (!parseDateKey(date) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return jsonError("Please choose the date and arrival time", 400);
      start = istAt(date, time);
    }
    const end = new Date(start.getTime() + hours * 3600_000);

    const rooms = await db.room.findMany({
      where: { outletId: ctx.outletId, isActive: true },
      select: { id: true, number: true, floor: true, status: true, roomTypeId: true },
    });
    const busy = await hourlyBusy(db, {
      restaurantId: ctx.restaurantId,
      roomIds: rooms.map((r) => r.id),
      start,
      end,
      now,
      excludeStayId: url.searchParams.get("exclude") || undefined,
    });
    rooms.sort((a, b) => a.number.localeCompare(b.number, undefined, { numeric: true }));

    return NextResponse.json({
      success: true,
      data: rooms.map((r) => ({ ...r, free: !busy.has(r.id), why: busy.get(r.id) ?? null })),
    });
  } catch (error) {
    console.error("Hourly rooms error:", error);
    return jsonError("Something went wrong", 500);
  }
}
