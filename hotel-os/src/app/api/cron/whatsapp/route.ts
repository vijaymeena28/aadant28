import { NextResponse } from "next/server";
import { safeEqual } from "@/lib/safe-equal";
import { db } from "@/lib/db";
import { addDays, today } from "@/lib/hotel";
import { restaurantHasAccess } from "@/lib/subscription";
import { sendBookingWhatsApp } from "@/lib/hotel/wa-messages";
import { whatsappConfigured } from "@/lib/whatsapp";

// Auto WhatsApp jo samay pe jaate hain — cron-job.org se har ghante; Vercel roz ek baar (backup).
// 1) Kal aane wale guest ko reminder (subah 10 baje IST ke baad)  2) Check-out ke 2 ghante baad Google review
// Ek booking pe ek hi baar (whatsapp_messages). Auth: "Authorization: Bearer <CRON_SECRET>" ya ?secret=
export const maxDuration = 60;

const REMINDER_FROM_HOUR = 10;
const REVIEW_AFTER_MS = 2 * 3600_000;
const REVIEW_UNTIL_MS = 26 * 3600_000;
const TIME_BUDGET_MS = 45_000;

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const given = request.headers.get("authorization")?.replace(/^Bearer /, "") || new URL(request.url).searchParams.get("secret");
  if (!secret || !safeEqual(given, secret)) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  if (!whatsappConfigured()) return NextResponse.json({ success: true, data: { skipped: "WhatsApp not set up" } });

  try {
    const started = Date.now();
    const settings = await db.hotelWhatsApp.findMany({ where: { enabled: true }, select: { restaurantId: true, arrivalReminder: true, reviewRequest: true } });
    // Plan khatam toh message nahi
    const active = (await Promise.all(settings.map(async (s) => ((await restaurantHasAccess(s.restaurantId)) ? s : null)))).filter((s) => s !== null);
    const remindFor = active.filter((s) => s.arrivalReminder).map((s) => s.restaurantId);
    const reviewFor = active.filter((s) => s.reviewRequest).map((s) => s.restaurantId);

    const istHour = Number(new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(11, 13));
    const now = Date.now();
    const [arrivals, checkouts] = await Promise.all([
      remindFor.length && istHour >= REMINDER_FROM_HOUR
        ? db.booking.findMany({
            where: { restaurantId: { in: remindFor }, status: "RESERVED", checkIn: addDays(today(), 1) },
            select: { id: true, groupId: true },
            take: 300,
          })
        : [],
      reviewFor.length
        ? db.booking.findMany({
            where: {
              restaurantId: { in: reviewFor },
              status: "CHECKED_OUT",
              checkedOutAt: { gte: new Date(now - REVIEW_UNTIL_MS), lte: new Date(now - REVIEW_AFTER_MS) },
            },
            select: { id: true, groupId: true },
            take: 300,
          })
        : [],
    ]);

    // Jo ja chuke unhe hatao; group mein ek hi message — group ke kisi bhi room pe gaya toh poora group ho gaya
    const onlyNew = async (list: { id: string; groupId: string | null }[], kind: "ARRIVAL_REMINDER" | "REVIEW_REQUEST") => {
      if (!list.length) return [];
      const groupIds = Array.from(new Set(list.map((b) => b.groupId).filter((g): g is string => !!g)));
      const groupBookings = groupIds.length ? await db.booking.findMany({ where: { groupId: { in: groupIds } }, select: { id: true, groupId: true } }) : [];
      const sent = await db.whatsAppMessage.findMany({ where: { kind, bookingId: { in: [...list.map((b) => b.id), ...groupBookings.map((b) => b.id)] } }, select: { bookingId: true } });
      const sentIds = new Set(sent.map((m) => m.bookingId));
      const done = new Set(groupBookings.filter((b) => sentIds.has(b.id)).map((b) => b.groupId));
      return list.filter((b) => {
        if (sentIds.has(b.id)) return false;
        if (!b.groupId) return true;
        if (done.has(b.groupId)) return false;
        done.add(b.groupId);
        return true;
      });
    };

    const counts = { reminders: 0, reviews: 0, failed: 0 };
    const jobs = [
      ...(await onlyNew(arrivals, "ARRIVAL_REMINDER")).map((b) => ({ id: b.id, kind: "ARRIVAL_REMINDER" as const })),
      ...(await onlyNew(checkouts, "REVIEW_REQUEST")).map((b) => ({ id: b.id, kind: "REVIEW_REQUEST" as const })),
    ];
    for (const j of jobs) {
      if (Date.now() - started > TIME_BUDGET_MS) break;
      const r = await sendBookingWhatsApp(j.id, j.kind);
      if (r.sent) counts[j.kind === "ARRIVAL_REMINDER" ? "reminders" : "reviews"]++;
      else if (r.error !== "Already sent" && r.error !== "off") counts.failed++;
    }
    return NextResponse.json({ success: true, data: { ...counts, pending: jobs.length } });
  } catch (error) {
    console.error("WhatsApp cron error:", error);
    return NextResponse.json({ success: false, error: "Failed" }, { status: 500 });
  }
}
