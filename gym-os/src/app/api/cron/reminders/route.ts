import { NextResponse } from "next/server";
import { safeEqual } from "@/lib/safe-equal";
import { db } from "@/lib/db";
import { dueReminders } from "@/lib/gym-reminders";
import { gymInfo } from "@/lib/gym-public";
import { remindWhen } from "@/lib/gym-shared";
import { notifyMember, notifyRestaurant, pushReady } from "@/lib/push";
import { todayKey } from "@/lib/time";

// Subah 10 baje (vercel.json) — har gym:
// 1) jin members ne member page pe "Reminder on" kiya hai unke phone pe renewal reminder (apne aap, free)
// 2) owner/staff ko: "Aaj 12 members ko WhatsApp reminder bhejna hai" → Reminders page (ek-ek tap)
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || !safeEqual(request.headers.get("authorization"), `Bearer ${secret}`)) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }
  try {
    const day = todayKey();
    // Har active gym (settings row na bani ho toh bhi — gymSettings() bana deta hai)
    const all = await db.restaurant.findMany({ where: { businessType: "GYM", isActive: true }, select: { id: true } });
    const done = await db.gymSettings.findMany({ where: { remindSentOn: day }, select: { restaurantId: true } });
    const skip = new Set(done.map((d) => d.restaurantId));
    const gyms = all.filter((r) => !skip.has(r.id)).map((r) => ({ restaurantId: r.id }));
    let memberPush = 0;
    let ownerPush = 0;
    for (const g of gyms) {
      const info = await gymInfo(g.restaurantId);
      if (!info) continue;
      const outlets = await db.outlet.findMany({ where: { restaurantId: g.restaurantId, isActive: true }, select: { id: true, name: true } });
      for (const o of outlets) {
        const { rows } = await dueReminders(g.restaurantId, o.id);
        if (!rows.length) continue;
        if (pushReady()) {
          for (const r of rows.filter((x) => x.hasPush && !x.pushSent)) {
            const n = await notifyMember(r.memberId, {
              title: `${info.name}: membership ${remindWhen(r.daysLeft)}`,
              body: r.daysLeft >= 0 ? "Tap to renew and keep training 💪" : "We miss you! Tap to renew 💪",
              url: `/gym/m/${r.portalToken}`,
              tag: `gym-renew-${r.membershipId}`,
              quiet: true,
            });
            if (n > 0) {
              await db.gymReminder.createMany({
                data: [{ restaurantId: g.restaurantId, outletId: o.id, memberId: r.memberId, membershipId: r.membershipId, offset: r.offset, channel: "PUSH" }],
                skipDuplicates: true,
              });
              memberPush++;
            }
          }
        }
        const toSend = rows.filter((x) => !x.whatsappSent).length;
        if (toSend) {
          await notifyRestaurant(
            g.restaurantId,
            {
              title: `${toSend} renewal reminder${toSend === 1 ? "" : "s"} today${outlets.length > 1 ? ` · ${o.name}` : ""}`,
              body: "Tap to send them on WhatsApp — one tap each",
              url: "/gym/dashboard/reminders",
              tag: `gym-remind-${day}`,
            },
            "members",
            o.id
          );
          ownerPush++;
        }
      }
      await db.gymSettings.updateMany({ where: { restaurantId: g.restaurantId }, data: { remindSentOn: day } });
    }
    return NextResponse.json({ success: true, data: { gyms: gyms.length, memberPush, ownerPush } });
  } catch (error) {
    console.error("Gym reminders cron error:", error);
    return NextResponse.json({ success: false, error: "Something went wrong" }, { status: 500 });
  }
}
