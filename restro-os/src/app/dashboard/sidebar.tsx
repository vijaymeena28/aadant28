"use client";

import { useEffect, useState } from "react";
import Link, { useLinkStatus } from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BellRing, BookOpen, CalendarCheck, ChefHat, CirclePlus, CreditCard, Gift, KeyRound, LayoutDashboard,
  LogOut, Menu as MenuIcon, Package, Printer, QrCode, ReceiptText, Settings, UserCog, Users, Wallet, X,
  type LucideIcon,
} from "lucide-react";
import { FullLogo } from "@/components/Logo";
import { canAccess, homeFor, type Section } from "@/lib/permissions";
import { clearPageCache } from "@/lib/page-cache";
import { InstallAppButton } from "@/components/install-app-button";

const menuItems: { name: string; href: string; icon: LucideIcon; section: Section }[] = [
  { name: "Dashboard", href: "/dashboard", icon: LayoutDashboard, section: "dashboard" },
  { name: "New Order", href: "/dashboard/orders/new", icon: CirclePlus, section: "takeorder" },
  { name: "Live Orders", href: "/dashboard/orders", icon: BellRing, section: "orders" },
  { name: "KOT", href: "/dashboard/kot", icon: ChefHat, section: "kot" },
  { name: "Menu", href: "/dashboard/menu", icon: BookOpen, section: "menu" },
  { name: "Tables & QR", href: "/dashboard/tables", icon: QrCode, section: "tables" },
  { name: "Billing", href: "/dashboard/billing", icon: ReceiptText, section: "billing" },
  { name: "Customers", href: "/dashboard/customers", icon: Users, section: "customers" },
  { name: "Inventory", href: "/dashboard/inventory", icon: Package, section: "inventory" },
  { name: "Rewards", href: "/dashboard/rewards", icon: Gift, section: "rewards" },
  { name: "Staff", href: "/dashboard/staff", icon: UserCog, section: "staff" },
  { name: "Attendance & Salary", href: "/dashboard/hr", icon: CalendarCheck, section: "hr" },
  { name: "Order QR Prints", href: "/dashboard/qr-orders", icon: Printer, section: "qrorders" },
  { name: "Payments", href: "/dashboard/payments", icon: Wallet, section: "payments" },
  { name: "Settings", href: "/dashboard/settings", icon: Settings, section: "settings" },
  { name: "Subscription", href: "/dashboard/subscribe", icon: CreditCard, section: "subscription" },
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

  // Click karte hi link highlight — page aane ka intezaar nahi (page aate hi asli pathname le leta hai)
  const [clickedHref, setClickedHref] = useState<string | null>(null);
  useEffect(() => setClickedHref(null), [pathname]);

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    clearPageCache();
    router.push("/login");
  };

  return (
    <>
      {/* Mobile top bar */}
      <div className="md:hidden fixed top-0 inset-x-0 z-30 h-14 bg-[#0F2E57] text-white flex flex-wrap items-center justify-between px-4 gap-2">
        {/* Logo dabao → apna main page (owner: Dashboard, kitchen: KOT, waiter: Live Orders) */}
        <Link href={homeFor(role)} aria-label="Go to home" className="cursor-pointer">
          <FullLogo imgClassName="h-9 w-auto" />
        </Link>
        <button onClick={() => setOpen(true)} className="p-2 -mr-2" aria-label="Open menu">
          <MenuIcon className="w-6 h-6" />
        </button>
      </div>

      {open && <div className="md:hidden fixed inset-0 z-40 bg-black/50" onClick={() => setOpen(false)} />}

      <aside
        className={`fixed left-0 top-0 z-50 h-screen w-64 bg-[#0F2E57] text-white flex flex-col transition-transform md:translate-x-0 ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="p-5 border-b border-white/10 flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <Link href={homeFor(role)} onClick={() => setOpen(false)} aria-label="Go to home" className="block cursor-pointer">
              <FullLogo imgClassName="w-48 h-auto" />
            </Link>
            {restaurantName && (
              <p className="text-xs text-[#9CC4F0] mt-2 truncate">{restaurantName}</p>
            )}
          </div>
          <button onClick={() => setOpen(false)} className="md:hidden text-[#9CC4F0] hover:text-white p-1" aria-label="Close menu">
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 py-4 overflow-y-auto" style={{ scrollbarWidth: "thin", scrollbarColor: "rgba(156,196,240,0.35) transparent" }}>
          {visibleItems.map((item) => {
            const isActive = (clickedHref ?? pathname) === item.href;
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => {
                  if (item.href !== pathname) setClickedHref(item.href);
                  setOpen(false);
                }}
                className={`group flex items-center gap-3 mx-3 my-0.5 px-3 py-2.5 rounded-lg text-sm transition ${
                  isActive
                    ? "bg-[#1E6FD9] text-white font-medium shadow-sm"
                    : "text-[#C9DCF2] hover:bg-white/10 hover:text-white"
                }`}
              >
                <Icon className={`w-[18px] h-[18px] shrink-0 ${isActive ? "text-white" : "text-[#7DB8F5] group-hover:text-white"}`} strokeWidth={2} />
                <span>{item.name}</span>
                <LinkPending />
              </Link>
            );
          })}
        </nav>

        <div className="p-4 border-t border-white/10">
          {/* Phone pe app ki tarah install — pehle se app mein khula ho toh nahi dikhta */}
          <div className="mb-3">
            <InstallAppButton variant="dark" />
          </div>
          <div className="mb-3">
            <p className="text-sm font-medium truncate">{userName}</p>
            <p className="text-xs text-[#9CC4F0]">{role}</p>
            <Link href="/change-password" className="inline-flex items-center gap-1.5 text-xs text-[#C9DCF2] hover:text-white mt-1">
              <KeyRound className="w-3.5 h-3.5" /> Change password
            </Link>
          </div>
          <button
            onClick={handleLogout}
            className="w-full flex items-center gap-2 px-3 py-2 text-sm text-[#C9DCF2] hover:text-white hover:bg-white/10 rounded-lg transition text-left"
          >
            <LogOut className="w-4 h-4" /> Logout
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
