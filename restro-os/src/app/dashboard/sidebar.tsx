"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

const menuItems = [
  { name: "Dashboard", href: "/dashboard", icon: "📊" },
  { name: "Live Orders", href: "/dashboard/orders", icon: "🔔" },
  { name: "KOT", href: "/dashboard/kot", icon: "🍳" },
  { name: "Menu", href: "/dashboard/menu", icon: "📋" },
  { name: "Tables & QR", href: "/dashboard/tables", icon: "🪑" },
  { name: "Billing", href: "/dashboard/billing", icon: "🧾" },
  { name: "Customers", href: "/dashboard/customers", icon: "👥" },
  { name: "Settings", href: "/dashboard/settings", icon: "⚙️" },
];

interface SidebarProps {
  userName: string;
  restaurantName: string | null;
  role: string;
}

export function DashboardSidebar({ userName, restaurantName, role }: SidebarProps) {
  const pathname = usePathname();
  const router = useRouter();

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
  };

  return (
    <aside className="fixed left-0 top-0 h-screen w-64 bg-gray-900 text-white flex flex-col">
      {/* Logo */}
      <div className="p-5 border-b border-gray-800">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 bg-orange-500 rounded-lg flex items-center justify-center">
            <span className="text-white font-bold">R</span>
          </div>
          <span className="font-bold text-lg">RestroOS</span>
        </div>
        {restaurantName && (
          <p className="text-xs text-gray-400 mt-2 truncate">{restaurantName}</p>
        )}
      </div>

      {/* Menu Items */}
      <nav className="flex-1 py-4 overflow-y-auto">
        {menuItems.map((item) => {
          const isActive = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex items-center gap-3 px-5 py-2.5 text-sm transition ${
                isActive
                  ? "bg-gray-800 text-white border-r-2 border-orange-500"
                  : "text-gray-400 hover:bg-gray-800 hover:text-white"
              }`}
            >
              <span className="text-lg">{item.icon}</span>
              <span>{item.name}</span>
            </Link>
          );
        })}
      </nav>

      {/* User Info + Logout */}
      <div className="p-4 border-t border-gray-800">
        <div className="mb-3">
          <p className="text-sm font-medium truncate">{userName}</p>
          <p className="text-xs text-gray-500">{role}</p>
        </div>
        <button
          onClick={handleLogout}
          className="w-full px-3 py-2 text-sm text-gray-400 hover:text-white hover:bg-gray-800 rounded-lg transition text-left"
        >
          🚪 Logout
        </button>
      </div>
    </aside>
  );
}