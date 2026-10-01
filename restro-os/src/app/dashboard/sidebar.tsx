"use client";

import { useEffect, useState } from "react";
import Link, { useLinkStatus } from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { FullLogo } from "@/components/Logo";
import { canAccess, homeFor, type Section } from "@/lib/permissions";

const menuItems: { name: string; href: string; icon: string; section: Section }[] = [
  { name: "Dashboard", href: "/dashboard", icon: "📊", section: "dashboard" },
  { name: "New Order", href: "/dashboard/orders/new", icon: "➕", section: "takeorder" },
  { name: "Live Orders", href: "/dashboard/orders", icon: "🔔", section: "orders" },
  { name: "KOT", href: "/dashboard/kot", icon: "🍳", section: "kot" },
  { name: "Menu", href: "/dashboard/menu", icon: "📋", section: "menu" },
  { name: "Tables & QR", href: "/dashboard/tables", icon: "🪑", section: "tables" },
  { name: "Billing", href: "/dashboard/billing", icon: "🧾", section: "billing" },
  { name: "Customers", href: "/dashboard/customers", icon: "👥", section: "customers" },
  { name: "Inventory", href: "/dashboard/inventory", icon: "📦", section: "inventory" },
  { name: "Rewards", href: "/dashboard/rewards", icon: "🎁", section: "rewards" },
  { name: "Staff", href: "/dashboard/staff", icon: "🧑‍🍳", section: "staff" },
  { name: "Attendance & Salary", href: "/dashboard/hr", icon: "🗓️", section: "hr" },
  { name: "Order QR Prints", href: "/dashboard/qr-orders", icon: "🖨️", section: "qrorders" },
  { name: "Payments", href: "/dashboard/payments", icon: "💰", section: "payments" },
  { name: "Settings", href: "/dashboard/settings", icon: "⚙️", section: "settings" },
  { name: "Subscription", href: "/dashboard/subscribe", icon: "💳", section: "subscription" },
];

interface SidebarProps {
  userName: string;
  restaurantName: string | null;
  role: string;
  locked?: boolean;
}

export function DashboardSidebar({ userName, restaurantName, role, locked }: SidebarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);

  // Plan active nahi — sirf Subscription dikhao
  const visibleItems = locked
    ? menuItems.filter((item) => item.section === "subscription")
    : menuItems.filter((item) => canAccess(role, item.section));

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
      <div className="md:hidden fixed top-0 inset-x-0 z-30 h-14 bg-[#0F2E57] text-white flex items-center justify-between px-4">
        {/* Logo dabao → apna main page (owner: Dashboard, kitchen: KOT, waiter: Live Orders) */}
        <Link href={homeFor(role)} aria-label="Go to home" className="cursor-pointer">
          <FullLogo imgClassName="h-9 w-auto" />
        </Link>
        <button onClick={() => setOpen(true)} className="text-2xl px-2" aria-label="Open menu">
          ☰
        </button>
      </div>

      {open && <div className="md:hidden fixed inset-0 z-40 bg-black/50" onClick={() => setOpen(false)} />}

      <aside
        className={`fixed left-0 top-0 z-50 h-screen w-64 bg-[#0F2E57] text-white flex flex-col transition-transform md:translate-x-0 ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="p-5 border-b border-white/10 flex items-start justify-between">
          <div className="min-w-0">
            <Link href={homeFor(role)} onClick={() => setOpen(false)} aria-label="Go to home" className="block cursor-pointer">
              <FullLogo imgClassName="w-48 h-auto" />
            </Link>
            {restaurantName && (
              <p className="text-xs text-[#9CC4F0] mt-2 truncate">{restaurantName}</p>
            )}
          </div>
          <button onClick={() => setOpen(false)} className="md:hidden text-[#9CC4F0] text-xl" aria-label="Close menu">
            ✕
          </button>
        </div>

        <nav className="flex-1 py-4 overflow-y-auto" style={{ scrollbarWidth: "thin", scrollbarColor: "rgba(156,196,240,0.35) transparent" }}>
          {visibleItems.map((item) => {
            const isActive = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 px-5 py-2.5 text-sm transition ${
                  isActive
                    ? "bg-[#1E6FD9] text-white border-r-4 border-[#7DB8F5]"
                    : "text-[#C9DCF2] hover:bg-white/10 hover:text-white"
                }`}
              >
                <span className="text-lg">{item.icon}</span>
                <span>{item.name}</span>
                <LinkPending />
              </Link>
            );
          })}
        </nav>

        <div className="p-4 border-t border-white/10">
          <div className="mb-3">
            <p className="text-sm font-medium truncate">{userName}</p>
            <p className="text-xs text-[#9CC4F0]">{role}</p>
            <Link href="/change-password" className="text-xs text-[#C9DCF2] hover:text-white">🔑 Change password</Link>
          </div>
          <button
            onClick={handleLogout}
            className="w-full px-3 py-2 text-sm text-[#C9DCF2] hover:text-white hover:bg-white/10 rounded-lg transition text-left"
          >
            🚪 Logout
          </button>
        </div>
      </aside>
    </>
  );
}

// Click hote hi link pe chhota spinner — page khulne tak pata rahe ki kaam ho raha hai
function LinkPending() {
  const { pending } = useLinkStatus();
  if (!pending) return null;
  return (
    <span
      aria-hidden
      className="ml-auto w-3.5 h-3.5 border-2 border-white/70 border-t-transparent rounded-full animate-spin"
    />
  );
}
