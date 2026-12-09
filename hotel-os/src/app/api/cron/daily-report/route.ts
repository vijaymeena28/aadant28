import { NextResponse } from "next/server";
import { safeEqual } from "@/lib/safe-equal";
import { db } from "@/lib/db";
import { notifyHotel } from "@/lib/push";
import { emailLayout, sendEmail } from "@/lib/email";
import { restaurantHasAccess } from "@/lib/subscription";
import { todayKey } from "@/lib/time";
import { dailySummary } from "@/lib/hotel/daily";
import { sendOwnerSummaryWhatsApp } from "@/lib/hotel/wa-messages";

// Roz raat ka report — har hotel apna samay chunta hai (Settings, reportHour IST). Har ghante chal sake (cron-job.org)
// ya Vercel ka roz raat wala cron. Ek din mein ek hi baar (reportNotifiedOn).
// Auth: "Authorization: Bearer <CRON_SECRET>" ya ?secret=
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const url = new URL(request.url);
  const given = request.headers.get("authorization")?.replace(/^Bearer /, "") || url.searchParams.get("secret");
  if (!secret || !safeEqual(given, secret)) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

  try {
    const day = todayKey();
    const nowHour = Number(new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(11, 13));
    const hotels = await db.restaurant.findMany({
      where: {
        businessType: "HOTEL",
        isActive: true,
        reportHour: { not: null, lte: nowHour },
        OR: [{ reportNotifiedOn: null }, { reportNotifiedOn: { not: day } }],
      },
      select: { id: true, name: true },
    });

    let sent = 0;
    for (const h of hotels) {
      // Do cron ek saath chalein toh bhi ek hi baar
      const claimed = await db.restaurant.updateMany({
        where: { id: h.id, OR: [{ reportNotifiedOn: null }, { reportNotifiedOn: { not: day } }] },
        data: { reportNotifiedOn: day },
      });
      if (!claimed.count || !(await restaurantHasAccess(h.id))) continue;
      try {
        const outlets = await db.outlet.findMany({ where: { restaurantId: h.id, isActive: true }, orderBy: { createdAt: "asc" }, select: { id: true, name: true } });
        const parts: { name: string; lines: string[]; alerts: string[] }[] = [];
        for (const o of outlets) {
          const s = await dailySummary(o.id);
          if (!s.rooms) continue;
          parts.push({ name: o.name, lines: s.lines, alerts: s.alerts });
          // Dhyan wali baatein pehle — notification mein 4 line hi dikhti hain
          await notifyHotel(
            h.id,
            {
              title: `${h.name}${outlets.length > 1 ? ` · ${o.name}` : ""} — today${s.alerts.length ? ` · ${s.alerts.length} need attention` : ""}`,
              body: [...s.alerts.slice(0, 2), ...s.lines].slice(0, 4).join("\n"),
              url: s.alerts.length ? "/hotel/dashboard" : "/hotel/dashboard/reports",
              tag: `daily-${o.id}`,
            },
            "reports",
            o.id
          );
          // Owner ke WhatsApp pe bhi (setting chalu ho toh)
          await sendOwnerSummaryWhatsApp(h.id, o.id, `${h.name}${outlets.length > 1 ? ` · ${o.name}` : ""}`, day, s.alerts, s.lines).catch((e) => console.error("Owner WhatsApp error:", h.id, e));
        }
        if (!parts.length) continue;

        // Owner ko email
        const owners = await db.restaurantUser.findMany({ where: { restaurantId: h.id, role: "OWNER", isActive: true }, select: { user: { select: { email: true } } } });
        const subject = `${h.name} — today's report (${day})`;
        const text = parts
          .map((p) => `${p.name}\n${p.alerts.length ? `Needs attention:\n${p.alerts.map((a) => `- ${a}`).join("\n")}\n\n` : ""}${p.lines.join("\n")}`)
          .join("\n\n");
        const html = emailLayout(
          `Today at ${esc(h.name)}`,
          parts
            .map(
              (p) =>
                `${parts.length > 1 ? `<h3 style="margin:16px 0 6px">${esc(p.name)}</h3>` : ""}` +
                (p.alerts.length
                  ? `<div style="background:#FEF3C7;border:1px solid #FCD34D;border-radius:8px;padding:8px 12px;margin:8px 0"><b>Needs attention</b><ul style="padding-left:18px;margin:6px 0;line-height:1.7">${p.alerts.map((a) => `<li>${esc(a)}</li>`).join("")}</ul></div>`
                  : "") +
                `<ul style="padding-left:18px;line-height:1.7">${p.lines.map((l) => `<li>${esc(l)}</li>`).join("")}</ul>`
            )
            .join("")
        );
        for (const o of owners) await sendEmail(o.user.email, subject, html, text);
        sent++;
      } catch (error) {
        console.error("Hotel daily report error:", h.id, error);
      }
    }
    return NextResponse.json({ success: true, data: { hotels: hotels.length, sent } });
  } catch (error) {
    console.error("Daily report cron error:", error);
    return NextResponse.json({ success: false, error: "Failed" }, { status: 500 });
  }
}
