import { NextResponse } from "next/server";
import { db } from "@/lib/db";

// Roz raat Vercel Cron chalata hai (vercel.json) — purana log/history data hatao taaki DB na phoole.
// Orders, invoices, customers KABHI nahi hatte (GST ke liye saalon rakhne padte hain).
// Kitne din rakhna hai: DATA_RETENTION_DAYS (.env), default 365.
// Vercel CRON_SECRET env set hone pe "Authorization: Bearer <CRON_SECRET>" bhejta hai.
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  try {
    const days = Math.max(90, Number(process.env.DATA_RETENTION_DAYS) || 365);
    const cutoff = new Date(Date.now() - days * 86400000);

    const [auditLogs, statusHistory, stockMoves, resetTokens] = await Promise.all([
      db.auditLog.deleteMany({ where: { createdAt: { lt: cutoff } } }),
      db.orderStatusHistory.deleteMany({ where: { changedAt: { lt: cutoff } } }),
      // Stock ki current quantity StockItem.currentQty mein hai — ye sirf history hai
      db.stockMove.deleteMany({ where: { createdAt: { lt: cutoff } } }),
      // Expire ho chuke password reset links
      db.passwordResetToken.deleteMany({ where: { expiresAt: { lt: new Date() } } }),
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
        },
      },
    });
  } catch (error) {
    console.error("Cleanup cron error:", error);
    return NextResponse.json({ success: false, error: "Something went wrong" }, { status: 500 });
  }
}
