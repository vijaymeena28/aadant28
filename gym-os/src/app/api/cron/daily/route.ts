import { NextResponse } from "next/server";
import { safeEqual } from "@/lib/safe-equal";
import { db } from "@/lib/db";
import { gymOverview } from "@/lib/gym-overview";
import { inr } from "@/lib/gym-shared";
import { notifyRestaurant } from "@/lib/push";
import { todayKey } from "@/lib/time";

// Raat 10 baje (vercel.json) — har gym ke owner/manager ke phone pe din ka hisaab:
// "Aaj ₹12,500 · 3 naye · kal 8 renewal · 5 risk mein"
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || !safeEqual(request.headers.get("authorization"), `Bearer ${secret}`)) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }
  try {
    const day = todayKey();
    const gyms = await db.gymSettings.findMany({
      where: { reportHour: { not: null }, OR: [{ reportSentOn: null }, { reportSentOn: { not: day } }] },
      select: { restaurantId: true },
    });
    let sent = 0;
    for (const g of gyms) {
      const outlets = await db.outlet.findMany({ where: { restaurantId: g.restaurantId, isActive: true }, select: { id: true, name: true } });
      for (const o of outlets) {
        const ov = await gymOverview(g.restaurantId, o.id);
        const c = ov.counts;
        if (c.members === 0) continue;
        const renewSoon = ov.expiring.filter((r) => (r.daysLeft ?? 99) <= 1).length;
        const parts = [
          `${inr(c.todayCollection)} collected`,
          `${c.todayVisits} came`,
          c.newToday ? `${c.newToday} new` : null,
          renewSoon ? `${renewSoon} renewals due by tomorrow` : null,
          ov.risk.length ? `${ov.risk.length} at risk` : null,
          c.duesTotal ? `${inr(c.duesTotal)} pending` : null,
        ].filter(Boolean);
        await notifyRestaurant(
          g.restaurantId,
          { title: `Today at ${outlets.length > 1 ? o.name : "your gym"}`, body: parts.join(" · "), url: "/gym/dashboard", tag: `gym-report-${day}` },
          "reports",
          o.id
        );
        sent++;
      }
      await db.gymSettings.update({ where: { restaurantId: g.restaurantId }, data: { reportSentOn: day } });
    }
    return NextResponse.json({ success: true, data: { gyms: gyms.length, sent } });
  } catch (error) {
    console.error("Gym daily cron error:", error);
    return NextResponse.json({ success: false, error: "Something went wrong" }, { status: 500 });
  }
}
