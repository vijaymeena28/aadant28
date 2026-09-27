import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { startOfToday } from "@/lib/time";
import { canAccess, homeFor } from "@/lib/permissions";
import Link from "next/link";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const session = await getSession();

  if (!session.userId) {
    redirect("/login");
  }

  // Check restaurant
  const restaurantUser = await db.restaurantUser.findFirst({
    where: { userId: session.userId, isActive: true },
    include: { restaurant: true },
  });

  if (!restaurantUser) {
    redirect("/dashboard/setup");
  }

  const restaurant = restaurantUser.restaurant;

  if (!session.restaurantId) {
    session.restaurantId = restaurant.id;
    session.restaurantName = restaurant.name;
    session.role = restaurantUser.role;
    await session.save();
  }

  // Kitchen/Waiter ko seedha unke page pe bhejo
  if (!canAccess(restaurantUser.role, "dashboard")) {
    redirect(homeFor(restaurantUser.role));
  }

  const since = startOfToday();
  const [statusCounts, orderTotals, invoiceTotals, openTables] = await Promise.all([
    db.order.groupBy({
      by: ["status"],
      where: { restaurantId: restaurant.id, createdAt: { gte: since } },
      _count: true,
    }),
    db.order.aggregate({
      where: { restaurantId: restaurant.id, createdAt: { gte: since }, status: { not: "CANCELLED" } },
      _sum: { total: true },
    }),
    db.invoice.aggregate({
      where: { restaurantId: restaurant.id, createdAt: { gte: since } },
      _sum: { total: true },
      _count: true,
    }),
    db.diningSession.count({ where: { restaurantId: restaurant.id, status: "ACTIVE" } }),
  ]);

  const countOf = (...statuses: string[]) =>
    statusCounts.filter((s) => statuses.includes(s.status)).reduce((sum, s) => sum + s._count, 0);

  const totalOrders = countOf("NEW", "ACCEPTED", "PREPARING", "READY", "COMPLETED");
  const pending = countOf("NEW", "ACCEPTED", "PREPARING");
  const collected = Number(invoiceTotals._sum.total || 0);
  const orderValue = Number(orderTotals._sum.total || 0);

  const stats = [
    { label: "Today's Orders", value: String(totalOrders), sub: `${countOf("CANCELLED")} cancelled`, icon: "📦", color: "bg-blue-50 text-blue-700" },
    { label: "Collected", value: `₹${collected.toFixed(0)}`, sub: `${invoiceTotals._count} bills • ₹${orderValue.toFixed(0)} ordered`, icon: "💰", color: "bg-green-50 text-green-700" },
    { label: "In Kitchen", value: String(pending), sub: `${countOf("READY")} ready to serve`, icon: "⏳", color: "bg-yellow-50 text-yellow-700" },
    { label: "Open Tables", value: String(openTables), sub: "bill pending", icon: "🪑", color: "bg-purple-50 text-purple-700" },
  ];

  return (
    <div>
      <h1 className="text-2xl font-bold text-gray-900 mb-1">Dashboard</h1>
      <p className="text-gray-500 mb-8">Welcome back to {restaurant.name}</p>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        {stats.map((stat) => (
          <div key={stat.label} className="bg-white rounded-xl border border-gray-200 p-5">
            <span className={`text-xs font-medium px-2 py-1 rounded-full ${stat.color}`}>{stat.icon} {stat.label}</span>
            <p className="text-2xl font-bold text-gray-900 mt-3">{stat.value}</p>
            <p className="text-xs text-gray-500 mt-1">{stat.sub}</p>
          </div>
        ))}
      </div>

      <div className="bg-white rounded-xl border border-gray-200 p-6">
        <h2 className="font-semibold text-gray-900 mb-4">Quick Actions</h2>
        <div className="flex flex-wrap gap-3">
          <Link href="/dashboard/orders" className="px-4 py-2 bg-green-50 text-green-700 rounded-lg text-sm font-medium hover:bg-green-100 transition">🔔 View Orders</Link>
          <Link href="/dashboard/billing" className="px-4 py-2 bg-purple-50 text-purple-700 rounded-lg text-sm font-medium hover:bg-purple-100 transition">🧾 Billing</Link>
          {canAccess(restaurantUser.role, "menu") && (
            <Link href="/dashboard/menu" className="px-4 py-2 bg-orange-50 text-orange-700 rounded-lg text-sm font-medium hover:bg-orange-100 transition">📋 Manage Menu</Link>
          )}
          {canAccess(restaurantUser.role, "tables") && (
            <Link href="/dashboard/tables" className="px-4 py-2 bg-blue-50 text-blue-700 rounded-lg text-sm font-medium hover:bg-blue-100 transition">🪑 Manage Tables</Link>
          )}
          {canAccess(restaurantUser.role, "settings") && (
            <Link href="/dashboard/settings" className="px-4 py-2 bg-gray-50 text-gray-700 rounded-lg text-sm font-medium hover:bg-gray-100 transition">⚙️ Settings</Link>
          )}
        </div>
      </div>
    </div>
  );
}
