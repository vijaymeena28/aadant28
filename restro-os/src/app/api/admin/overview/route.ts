import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/admin";
import { demoBusinessIds } from "@/lib/demo";

// SHARED — admin home ke numbers, Restaurant, Hotel aur Billiard alag-alag
export async function GET() {
  try {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;

    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const in7Days = new Date(now.getTime() + 7 * 86400000);

    const [businesses, activeSubs, expiringSubs, subRevenue, qrPending, qrRevenue] = await Promise.all([
      // Team ke demo business ginti mein nahi
      db.restaurant.findMany({ where: { id: { notIn: await demoBusinessIds() } }, select: { id: true, businessType: true } }),
      db.subscription.findMany({
        where: { status: "ACTIVE", endDate: { gte: now } },
        select: { restaurantId: true, userId: true, product: true },
      }),
      db.subscription.findMany({ where: { status: "ACTIVE", endDate: { gte: now, lte: in7Days } }, select: { restaurantId: true, product: true } }),
      db.subscription.aggregate({
        where: { status: "ACTIVE", source: "PAYMENT", startDate: { gte: monthStart } },
        _sum: { amount: true },
      }),
      db.qrOrder.count({ where: { status: { in: ["PAID", "IN_PROGRESS", "SHIPPED"] } } }),
      db.qrOrder.aggregate({ where: { paidAt: { gte: monthStart } }, _sum: { total: true } }),
    ]);

    // Plan kis product ka — subscription.product se; abhi setup nahi kiya (restaurantId null) toh "not set up"
    const kind = (s: { restaurantId: string | null; product: string }) => (s.restaurantId ? s.product : "PENDING");
    const activeBy = (k: string) => new Set(activeSubs.filter((s) => kind(s) === k).map((s) => s.restaurantId || `u:${s.userId}`)).size;
    const expiringBy = (k: string) => expiringSubs.filter((s) => kind(s) === k).length;

    return NextResponse.json({
      success: true,
      data: {
        restaurants: businesses.filter((b) => b.businessType === "RESTAURANT").length,
        activeRestaurants: activeBy("RESTAURANT"),
        expiringRestaurants: expiringBy("RESTAURANT"),
        hotels: businesses.filter((b) => b.businessType === "HOTEL").length,
        activeHotels: activeBy("HOTEL"),
        expiringHotels: expiringBy("HOTEL"),
        billiards: businesses.filter((b) => b.businessType === "BILLIARD").length,
        activeBilliards: activeBy("BILLIARD"),
        expiringBilliards: expiringBy("BILLIARD"),
        gyms: businesses.filter((b) => b.businessType === "GYM").length,
        activeGyms: activeBy("GYM"),
        expiringGyms: expiringBy("GYM"),
        // Plan liya par restaurant/hotel/club abhi setup nahi kiya
        paidNotSetUp: activeBy("PENDING"),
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
