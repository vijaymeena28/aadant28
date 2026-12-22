import { NextResponse } from "next/server";
import { safeEqual } from "@/lib/safe-equal";
import { db } from "@/lib/db";
import { syncImport } from "@/lib/hotel/ical";
import { checkOtaCounts } from "@/lib/hotel/ota-counts";
import { settlePendingAdvances } from "@/lib/hotel/pay";
import { cronInstant } from "@/lib/hotel/instant";

// Saare OTA calendar links sync (+ Razorpay advance ka nishaan) — cron-job.org se har ghante; Vercel roz ek baar (backup).
// Ek saath kuch links, aur samay ki seema — jo bach gaye woh agli baar pehle (sabse purana sync pehle).
// Auth: "Authorization: Bearer <CRON_SECRET>" ya ?secret=
export const maxDuration = 60;

const PARALLEL = 6;
const TIME_BUDGET_MS = 45_000;

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const given = request.headers.get("authorization")?.replace(/^Bearer /, "") || new URL(request.url).searchParams.get("secret");
  if (!secret || !safeEqual(given, secret)) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  try {
    const started = Date.now();
    // Razorpay advance — paisa aa gaya par guest ka page band ho gaya tha: har ghante hotel ke Razorpay se pooch kar "received".
    // Sabse pehle aur thodi der (8 sec tak) — calendar sync lamba chale toh bhi ye chhoote nahi
    const advances = await settlePendingAdvances(started + 8_000).catch((e) => {
      console.error("Advance settle sweep error:", e);
      return { checked: 0, settled: 0 };
    });
    // Website se "pay karke book" — adhoore payment ek baar aur dekho, purani bina paise wali request band (6 sec tak)
    const instant = await cronInstant(Date.now() + 6_000).catch((e) => {
      console.error("Instant booking sweep error:", e);
      return { checked: 0, booked: 0, closed: 0 };
    });
    const list = await db.roomCalendarImport.findMany({ orderBy: { lastSyncAt: { sort: "asc", nulls: "first" } }, take: 300, select: { id: true } });
    let ok = 0;
    let failed = 0;
    let changed = 0;
    let next = 0;
    const worker = async () => {
      while (next < list.length && Date.now() - started < TIME_BUDGET_MS) {
        const r = await syncImport(list[next++].id);
        if (r.ok) {
          ok++;
          changed += r.changed ?? 0;
        } else failed++;
      }
    };
    await Promise.all(Array.from({ length: PARALLEL }, worker));

    // OTA par ginti haath se (Booking.com / MMT) — naya din aaya, calendar se booking aayi: har ghante dobara, phone alert bhi
    const counted = await db.otaCountSetting.findMany({ where: { enabled: true }, orderBy: { checkedAt: { sort: "asc", nulls: "first" } }, select: { outletId: true } });
    let counts = 0;
    for (const c of counted) {
      if (Date.now() - started > TIME_BUDGET_MS + 10_000) break;
      await checkOtaCounts(c.outletId)
        .then(() => counts++)
        .catch((e) => console.error("OTA room count check error:", e));
    }
    return NextResponse.json({ success: true, data: { total: list.length, ok, failed, changed, skipped: list.length - ok - failed, roomCounts: counts, advances, instant } });
  } catch (error) {
    console.error("iCal sync cron error:", error);
    return NextResponse.json({ success: false, error: "Failed" }, { status: 500 });
  }
}
