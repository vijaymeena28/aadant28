import { NextResponse } from "next/server";
import { safeEqual } from "@/lib/safe-equal";
import { db } from "@/lib/db";
import { syncImport } from "@/lib/hotel/ical";

// Saare OTA calendar links sync — cron-job.org se har ghante; Vercel roz ek baar (backup).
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
    return NextResponse.json({ success: true, data: { total: list.length, ok, failed, changed, skipped: list.length - ok - failed } });
  } catch (error) {
    console.error("iCal sync cron error:", error);
    return NextResponse.json({ success: false, error: "Failed" }, { status: 500 });
  }
}
