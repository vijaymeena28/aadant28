import { NextResponse } from "next/server";
import { safeEqual } from "@/lib/safe-equal";
import { db } from "@/lib/db";
import { todayKey } from "@/lib/time";

// Roz raat Vercel Cron chalata hai (vercel.json) — purana log/history data hatao taaki DB na phoole.
// Orders, invoices, customers KABHI nahi hatte (GST ke liye saalon rakhne padte hain).
// Kitne din rakhna hai: DATA_RETENTION_DAYS (.env), default 365.
// Vercel CRON_SECRET env set hone pe "Authorization: Bearer <CRON_SECRET>" bhejta hai.
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || !safeEqual(request.headers.get("authorization"), `Bearer ${secret}`)) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  try {
    const days = Math.max(90, Number(process.env.DATA_RETENTION_DAYS) || 365);
    const cutoff = new Date(Date.now() - days * 86400000);

    // Daily order/KOT/game counters (key ke end mein YYYY-MM-DD) — 2 din se purane kaam ke nahi
    const counterCutoff = todayKey(new Date(Date.now() - 2 * 86400000));

    // Alert ka ghante wala gap (value = epoch seconds) — ghanta beet gaya toh kaam ka nahi
    const nowSec = Math.floor(Date.now() / 1000);

    const [auditLogs, statusHistory, stockMoves, resetTokens, rateKeys, dayCounters, alertKeys] = await Promise.all([
      // Sign-up par di gayi marzi (DPDP) ka saboot nahi hatate
      db.auditLog.deleteMany({ where: { createdAt: { lt: cutoff }, action: { not: "SIGNUP_CONSENT" } } }),
      db.orderStatusHistory.deleteMany({ where: { changedAt: { lt: cutoff } } }),
      // Stock ki current quantity StockItem.currentQty mein hai — ye sirf history hai
      db.stockMove.deleteMany({ where: { createdAt: { lt: cutoff } } }),
      // Expire ho chuke password reset links
      db.passwordResetToken.deleteMany({ where: { expiresAt: { lt: new Date() } } }),
      // Rate limit windows — sab minutes/ghanton wale, raat ko sab hata do
      db.$executeRaw`DELETE FROM counters WHERE key LIKE 'rl:%'`,
      db.$executeRaw`DELETE FROM counters WHERE key ~ '^(order|kot|game):.*:[0-9]{4}-[0-9]{2}-[0-9]{2}$' AND right(key, 10) < ${counterCutoff}`,
      // Galti alert / email ginti (lib/alert.ts, chaaron apps): din wale 2 din baad, ghante wale gap beetne ke baad
      db.$executeRaw`DELETE FROM counters WHERE (key ~ '^(alert-n|alert-day|mail-day):.*[0-9]{4}-[0-9]{2}-[0-9]{2}$' AND right(key, 10) < ${counterCutoff}) OR (key LIKE 'alert:%' AND value < ${nowSec - 3600})`,
    ]);

    return NextResponse.json({
      success: true,
      data: {
        retentionDays: days,
        deleted: {
          auditLogs: auditLogs.count,
          orderStatusHistory: statusHistory.count,
          stockMoves: stockMoves.count,
          passwordResetTokens: resetTokens.count,
          rateLimitKeys: rateKeys,
          dailyCounters: dayCounters,
          alertCounters: alertKeys,
        },
      },
    });
  } catch (error) {
    console.error("Cleanup cron error:", error);
    return NextResponse.json({ success: false, error: "Something went wrong" }, { status: 500 });
  }
}
