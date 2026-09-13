import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { db } from "@/lib/db";
import Link from "next/link";

export default async function DashboardPage() {
  const session = await getSession();

  if (!session.userId) {
    redirect("/login");
  }

  // Check if user has a restaurant
  const restaurantUser = await db.restaurantUser.findFirst({
    where: { userId: session.userId, isActive: true },
    include: { restaurant: true },
  });

  // Agar restaurant nahi hai toh setup pe bhejo
  if (!restaurantUser) {
    redirect("/dashboard/setup");
  }

  const restaurant = restaurantUser.restaurant;

  // Update session with restaurant info
  if (!session.restaurantId) {
    session.restaurantId = restaurant.id;
    session.restaurantName = restaurant.name;
    session.role = restaurantUser.role;
    await session.save();
  }

  return (
    <div>
      <h1 className="text-2xl font-bold text-gray-900 mb-1">Dashboard</h1>
      <p className="text-gray-500 mb-8">Welcome back to {restaurant.name}</p>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        {[
          { label: "Today's Orders", value: "0", icon: "📦", color: "bg-blue-50 text-blue-700" },
          { label: "Revenue", value: "₹0", icon: "💰", color: "bg-green-50 text-green-700" },
          { label: "Pending", value: "0", icon: "⏳", color: "bg-yellow-50 text-yellow-700" },
          { label: "Completed", value: "0", icon: "✅", color: "bg-purple-50 text-purple-700" },
        ].map((stat) => (
          <div key={stat.label} className="bg-white rounded-xl border border-gray-200 p-5">
            <div className="flex items-center justify-between mb-3">
              <span className={`text-xs font-medium px-2 py-1 rounded-full ${stat.color}`}>
                {stat.icon} {stat.label}
              </span>
            </div>
            <p className="text-2xl font-bold text-gray-900">{stat.value}</p>
          </div>
        ))}
      </div>

      <div className="bg-white rounded-xl border border-gray-200 p-6">
        <h2 className="font-semibold text-gray-900 mb-4">Quick Actions</h2>
        <div className="flex flex-wrap gap-3">
          <Link
            href="/dashboard/menu"
            className="px-4 py-2 bg-orange-50 text-orange-700 rounded-lg text-sm font-medium hover:bg-orange-100 transition"
          >
            📋 Manage Menu
          </Link>
          <Link
            href="/dashboard/tables"
            className="px-4 py-2 bg-blue-50 text-blue-700 rounded-lg text-sm font-medium hover:bg-blue-100 transition"
          >
            🪑 Manage Tables
          </Link>
          <Link
            href="/dashboard/orders"
            className="px-4 py-2 bg-green-50 text-green-700 rounded-lg text-sm font-medium hover:bg-green-100 transition"
          >
            🔔 View Orders
          </Link>
          <Link
            href="/dashboard/settings"
            className="px-4 py-2 bg-gray-50 text-gray-700 rounded-lg text-sm font-medium hover:bg-gray-100 transition"
          >
            ⚙️ Settings
          </Link>
        </div>
      </div>
    </div>
  );
}