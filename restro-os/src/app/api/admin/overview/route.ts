import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/admin";

// Admin home ke numbers
export async function GET() {
  try {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;

    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const in7Days = new Date(now.getTime() + 7 * 86400000);

    const [restaurants, activeSubs, expiringSoon, subRevenue, qrPending, qrRevenue] = await Promise.all([
      db.restaurant.count(),
      db.subscription.findMany({
        where: { status: "ACTIVE", endDate: { gte: now } },
        select: { restaurantId: true, userId: true },
      }),
      db.subscription.count({ where: { status: "ACTIVE", endDate: { gte: now, lte: in7Days } } }),
      db.subscription.aggregate({
        where: { status: "ACTIVE", source: "PAYMENT", startDate: { gte: monthStart } },
        _sum: { amount: true },
      }),
      db.qrOrder.count({ where: { status: { in: ["PAID", "IN_PROGRESS", "SHIPPED"] } } }),
      db.qrOrder.aggregate({ where: { paidAt: { gte: monthStart } }, _sum: { total: true } }),
    ]);

    const activeRestaurants = new Set(activeSubs.map((s) => s.restaurantId || `u:${s.userId}`)).size;

    return NextResponse.json({
      success: true,
      data: {
        restaurants,
        activeRestaurants,
        expiringSoon,
        subscriptionRevenueThisMonth: Number(subRevenue._sum.amount || 0),
        qrOrdersToHandle: qrPending,
        qrRevenueThisMonth: Number(qrRevenue._sum.total || 0),
      },
    });
  } catch (error) {
    console.error("Admin overview error:", error);
    return NextResponse.json({ success: false, error: "Something went wrong" }, { status: 500 });
  }
}
