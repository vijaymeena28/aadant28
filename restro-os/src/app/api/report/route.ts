import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAuth, jsonError } from "@/lib/api";
import { getDailyReport, reportText } from "@/lib/daily-report";
import { istNow } from "@/lib/offers";

// GET ?date=YYYY-MM-DD — din ka hisaab (owner/manager)
export async function GET(request: Request) {
  try {
    const auth = await requireAuth("insights");
    if (auth.error) return auth.error;
    const q = new URL(request.url).searchParams.get("date") || "";
    const today = istNow().date;
    const date = /^\d{4}-\d{2}-\d{2}$/.test(q) && q <= today ? q : today;
    const [report, restaurant] = await Promise.all([
      getDailyReport(auth.ctx.restaurantId, date, auth.ctx.outletId),
      db.restaurant.findUnique({ where: { id: auth.ctx.restaurantId }, select: { name: true } }),
    ]);
    return NextResponse.json({ success: true, data: { report, today, shareText: reportText(report, restaurant?.name ?? "") } });
  } catch (error) {
    console.error("Daily report error:", error);
    return jsonError("Something went wrong", 500);
  }
}
