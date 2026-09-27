"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Logo } from "@/components/Logo";
import { canAccess, homeFor, type Section } from "@/lib/permissions";

const menuItems: { name: string; href: string; icon: string; section: Section }[] = [
  { name: "Dashboard", href: "/dashboard", icon: "📊", section: "dashboard" },
  { name: "Live Orders", href: "/dashboard/orders", icon: "🔔", section: "orders" },
  { name: "KOT", href: "/dashboard/kot", icon: "🍳", section: "kot" },
  { name: "Menu", href: "/dashboard/menu", icon: "📋", section: "menu" },
  { name: "Tables & QR", href: "/dashboard/tables", icon: "🪑", section: "tables" },
  { name: "Billing", href: "/dashboard/billing", icon: "🧾", section: "billing" },
  { name: "Customers", href: "/dashboard/customers", icon: "👥", section: "customers" },
  { name: "Staff", href: "/dashboard/staff", icon: "🧑‍🍳", section: "staff" },
  { name: "Settings", href: "/dashboard/settings", icon: "⚙️", section: "settings" },
  { name: "Subscription", href: "/dashboard/subscribe", icon: "💳", section: "subscription" },
];

interface SidebarProps {
  userName: string;
  restaurantName: string | null;
  role: string;
}

export function DashboardSidebar({ userName, restaurantName, role }: SidebarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);

  const visibleItems = menuItems.filter((item) => canAccess(role, item.section));

  // Mobile pe page badalte hi menu band
  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  // URL se seedha aaye page ki permission nahi hai toh apne home pe bhejo
  useEffect(() => {
    const current = menuItems.find((item) => item.href === pathname);
    if (current && !canAccess(role, current.section)) {
      router.replace(homeFor(role));
    }
  }, [pathname, role, router]);

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
  };

  return (
    <>
      {/* Mobile top bar */}
      <div className="md:hidden fixed top-0 inset-x-0 z-30 h-14 bg-gray-900 text-white flex items-center justify-between px-4">
        <Logo size={28} light />
        <button onClick={() => setOpen(true)} className="text-2xl px-2" aria-label="Open menu">
          ☰
        </button>
      </div>

      {open && <div className="md:hidden fixed inset-0 z-40 bg-black/50" onClick={() => setOpen(false)} />}

      <aside
        className={`fixed left-0 top-0 z-50 h-screen w-64 bg-gray-900 text-white flex flex-col transition-transform md:translate-x-0 ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="p-5 border-b border-gray-800 flex items-start justify-between">
          <div className="min-w-0">
            <Logo size={32} light />
            {restaurantName && (
              <p className="text-xs text-gray-400 mt-2 truncate">{restaurantName}</p>
            )}
          </div>
          <button onClick={() => setOpen(false)} className="md:hidden text-gray-400 text-xl" aria-label="Close menu">
            ✕
          </button>
        </div>

        <nav className="flex-1 py-4 overflow-y-auto">
          {visibleItems.map((item) => {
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
    </>
  );
}
