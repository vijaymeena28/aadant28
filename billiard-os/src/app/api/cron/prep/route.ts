import { NextResponse } from "next/server";
import { safeEqual } from "@/lib/safe-equal";
import { db } from "@/lib/db";
import { notifyRestaurant } from "@/lib/push";
import { getPrepForecast, prepSummary } from "@/lib/forecast";
import { getDailyReport, reportSummary } from "@/lib/daily-report";
import { istNow } from "@/lib/offers";
import { isMorningHour, prepDue } from "@/lib/prep-hours";

const DAY_MS = 86_400_000;

// "Kal ki tayari" phone notification — har owner apna samay chunta hai (Settings).
// Har ghante chalna chahiye: cron-job.org (free) ya Vercel ka roz raat 10 baje wala cron (fallback).
// Auth: "Authorization: Bearer <CRON_SECRET>" header, ya ?secret=<CRON_SECRET>
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const url = new URL(request.url);
  const given = request.headers.get("authorization")?.replace(/^Bearer /, "") || url.searchParams.get("secret");
  if (!secret || !safeEqual(given, secret)) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  try {
    const now = istNow();
    const nowHour = Number(now.time.slice(0, 2));

    // Jinke staff ne phone alert ON kiya hai aur aaj abhi tak nahi bheja
    const subs = await db.pushSubscription.findMany({ distinct: ["restaurantId"], select: { restaurantId: true } });
    const restaurants = subs.length
      ? await db.restaurant.findMany({
          where: {
            id: { in: subs.map((s) => s.restaurantId) },
            isActive: true,
            // Sirf restaurant — hotel ka apna roz ka report hotel-os bhejta hai
            businessType: "RESTAURANT",
            prepNotifyHour: { not: null },
            OR: [{ prepNotifiedOn: null }, { prepNotifiedOn: { not: now.date } }],
          },
          select: { id: true, prepNotifyHour: true },
        })
      : [];

    let sent = 0;
    for (const r of restaurants) {
      const hour = r.prepNotifyHour!;
      if (!prepDue(hour, nowHour)) continue;
      // Do cron ek saath chalein toh bhi ek hi baar
      const claimed = await db.restaurant.updateMany({
        where: { id: r.id, OR: [{ prepNotifiedOn: null }, { prepNotifiedOn: { not: now.date } }] },
        data: { prepNotifiedOn: now.date },
      });
      if (!claimed.count) continue;
      try {
        const morning = isMorningHour(hour);
        // Subah = aaj ki tayari (kal se dekho toh "kal" aaj hai)
        const f = await getPrepForecast(r.id, morning ? new Date(Date.now() - DAY_MS) : new Date());
        if (f.basedOn === 0 || f.orders === 0) continue;
        await notifyRestaurant(r.id, {
          title: `Prep for ${morning ? "today" : "tomorrow"} (${f.dayName})`,
          body: prepSummary(f),
          url: "/billiard/dashboard",
          tag: "prep-forecast",
        });
        sent++;
      } catch (err) {
        console.error("Prep forecast failed for", r.id, err);
      }
    }
    // Din ka hisaab — owner/manager ko, unke chune samay pe (raat 12–2 = pichhle din ka)
    const reportRestaurants = subs.length
      ? await db.restaurant.findMany({
          where: {
            id: { in: subs.map((s) => s.restaurantId) },
            isActive: true,
            // Sirf restaurant — hotel ka apna roz ka report hotel-os bhejta hai
            businessType: "RESTAURANT",
            reportHour: { not: null },
            OR: [{ reportNotifiedOn: null }, { reportNotifiedOn: { not: now.date } }],
          },
          select: { id: true, reportHour: true },
        })
      : [];
    let reports = 0;
    for (const r of reportRestaurants) {
      const hour = r.reportHour!;
      if (!prepDue(hour, nowHour)) continue;
      const claimed = await db.restaurant.updateMany({
        where: { id: r.id, OR: [{ reportNotifiedOn: null }, { reportNotifiedOn: { not: now.date } }] },
        data: { reportNotifiedOn: now.date },
      });
      if (!claimed.count) continue;
      try {
        const date = hour < 12 ? istNow(new Date(Date.now() - DAY_MS)).date : now.date;
        const rep = await getDailyReport(r.id, date);
        if (rep.bills === 0 && rep.orders === 0) continue;
        await notifyRestaurant(
          r.id,
          { title: `Today's sales — ${rep.dayName}`, body: reportSummary(rep), url: `/billiard/dashboard/report?date=${date}`, tag: "daily-report" },
          "insights"
        );
        reports++;
      } catch (err) {
        console.error("Daily report failed for", r.id, err);
      }
    }

    return NextResponse.json({ success: true, data: { hour: nowHour, checked: restaurants.length, sent, reports } });
  } catch (error) {
    console.error("Prep cron error:", error);
    return NextResponse.json({ success: false, error: "Something went wrong" }, { status: 500 });
  }
}
