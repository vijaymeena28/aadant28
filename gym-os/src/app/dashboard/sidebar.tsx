"use client";

import { useEffect, useState } from "react";
import Link, { useLinkStatus } from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3, BellRing, CalendarCheck, CalendarDays, ChevronRight, ClipboardList, CreditCard, Dumbbell, FileUp, KeyRound, LayoutDashboard, LogOut,
  Menu as MenuIcon, Package, PanelLeftClose, PanelLeftOpen, PhoneCall, Plus, QrCode, ReceiptText, ScanLine, Settings,
  Smartphone, Store, Trophy, UserCog, Users, Wallet, Wallet2, X, type LucideIcon,
} from "lucide-react";
import { canAccess, homeFor, ROLE_LABEL, type Role, type Section } from "@/lib/permissions";
import { clearPageCache } from "@/lib/page-cache";
import { InstallAppButton } from "@/components/install-app-button";
import { DashLanguageSwitch } from "./dash-language";
import { BranchSwitcher } from "./branch-switcher";
import { prefetchApi } from "./gym-ui";
import { TrainingVideoButton, TrainingVideoHost } from "@/components/training-video";

// Sidebar — safed, groups mein, har link ka rangeen icon dabba. Computer pe chhota (sirf icons) bhi ho sakta hai.

type Item = { name: string; href: string; icon: LucideIcon; section: Section; tone: string };

// tone = icon dabbe ka rang (bg + text)
const GROUPS: { title: string; items: Item[] }[] = [
  {
    title: "Overview",
    items: [
      { name: "Dashboard", href: "/dashboard", icon: LayoutDashboard, section: "dashboard", tone: "bg-blue-50 text-blue-600" },
      { name: "Members", href: "/dashboard/members", icon: Users, section: "members", tone: "bg-pink-50 text-pink-600" },
      { name: "My clients", href: "/dashboard/clients", icon: Dumbbell, section: "clients", tone: "bg-indigo-50 text-indigo-600" },
      { name: "Reminders", href: "/dashboard/reminders", icon: BellRing, section: "members", tone: "bg-green-50 text-green-700" },
      { name: "Attendance", href: "/dashboard/attendance", icon: ScanLine, section: "attendance", tone: "bg-emerald-50 text-emerald-600" },
      { name: "Inquiries", href: "/dashboard/inquiries", icon: PhoneCall, section: "inquiries", tone: "bg-orange-50 text-orange-600" },
    ],
  },
  {
    title: "Money",
    items: [
      { name: "Billing & Dues", href: "/dashboard/billing", icon: ReceiptText, section: "billing", tone: "bg-sky-50 text-sky-600" },
      { name: "Plans", href: "/dashboard/plans", icon: ClipboardList, section: "settings", tone: "bg-amber-50 text-amber-600" },
      { name: "Shop", href: "/dashboard/shop", icon: Package, section: "products", tone: "bg-teal-50 text-teal-600" },
      { name: "Expenses", href: "/dashboard/expenses", icon: Wallet2, section: "expenses", tone: "bg-rose-50 text-rose-600" },
      { name: "Reports", href: "/dashboard/reports", icon: BarChart3, section: "reports", tone: "bg-fuchsia-50 text-fuchsia-600" },
    ],
  },
  {
    title: "Training",
    items: [
      { name: "Workout & Diet", href: "/dashboard/training", icon: Dumbbell, section: "training", tone: "bg-indigo-50 text-indigo-600" },
      { name: "Classes", href: "/dashboard/classes", icon: CalendarDays, section: "classes", tone: "bg-lime-50 text-lime-700" },
      { name: "Leaderboard & Reviews", href: "/dashboard/engage", icon: Trophy, section: "engage", tone: "bg-yellow-50 text-yellow-700" },
    ],
  },
  {
    title: "Team",
    items: [
      { name: "Staff", href: "/dashboard/staff", icon: UserCog, section: "staff", tone: "bg-violet-50 text-violet-600" },
      { name: "Trainers & PT", href: "/dashboard/trainers", icon: Dumbbell, section: "staff", tone: "bg-indigo-50 text-indigo-600" },
      { name: "Attendance & Salary", href: "/dashboard/hr", icon: CalendarCheck, section: "hr", tone: "bg-lime-50 text-lime-700" },
    ],
  },
  {
    title: "Account",
    items: [
      { name: "Counter QR", href: "/dashboard/qr", icon: QrCode, section: "settings", tone: "bg-slate-100 text-slate-700" },
      { name: "Import data", href: "/dashboard/import", icon: FileUp, section: "settings", tone: "bg-cyan-50 text-cyan-700" },
      { name: "Payments", href: "/dashboard/payments", icon: Wallet, section: "payments", tone: "bg-emerald-50 text-emerald-700" },
      { name: "Branches", href: "/dashboard/branches", icon: Store, section: "settings", tone: "bg-amber-50 text-amber-700" },
      { name: "Settings", href: "/dashboard/settings", icon: Settings, section: "settings", tone: "bg-gray-100 text-gray-600" },
      { name: "Subscription", href: "/dashboard/subscribe", icon: CreditCard, section: "subscription", tone: "bg-blue-50 text-blue-700" },
    ],
  },
];
const ALL_ITEMS = GROUPS.flatMap((g) => g.items);

// Link pe ungli/mouse aate hi us page ka data bhi mangwa lo (page wahi URL maangta hai jo yahan likha hai)
const todayKey = () => new Date(Date.now() + 5.5 * 3600000).toISOString().slice(0, 10);
const PAGE_DATA: Record<string, () => string> = {
  "/dashboard/members": () => "members?tab=all&q=",
  "/dashboard/clients": () => "clients",
  "/dashboard/reminders": () => "reminders",
  "/dashboard/attendance": () => `attendance?date=${todayKey()}`,
  "/dashboard/inquiries": () => "inquiries?tab=open",
  "/dashboard/billing": () => `payments?from=${todayKey()}&to=${todayKey()}`,
  "/dashboard/plans": () => "plans",
  "/dashboard/shop": () => "products",
  "/dashboard/expenses": () => `expenses?from=${todayKey().slice(0, 7)}-01&to=${todayKey()}`,
  "/dashboard/reports": () => `reports?from=${todayKey().slice(0, 7)}-01&to=${todayKey()}`,
  "/dashboard/training": () => "charts",
  "/dashboard/classes": () => `classes?date=${todayKey()}`,
  "/dashboard/engage": () => "engage",
  "/dashboard/trainers": () => "trainers/report",
};

const COLLAPSE_KEY = "restroos-sidebar-collapsed";

interface SidebarProps {
  // Naya owner — pehli baar Training video popup
  welcomeUserId?: string | null;
  userName: string;
  restaurantName: string | null;
  role: string;
  // Owner ka chuna access (Staff page) — null = role ka default
  access?: string[] | null;
  locked?: boolean;
  // Multi-branch — khaali = badal nahi sakte
  outlets?: { id: string; name: string }[];
  currentOutlet?: { id: string; name: string } | null;
}

function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("") || "?";
}

export function DashboardSidebar({ userName, restaurantName, role, access = null, locked, outlets = [], currentOutlet = null, welcomeUserId = null }: SidebarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [pending, setPending] = useState(0);
  // Restaurant logo — /api/restaurant/logo (cache ke saath); na ho toh initials
  const [logoOk, setLogoOk] = useState(true);
  const [logoVer, setLogoVer] = useState(0);

  // Chhota/bada — yaad rakho; main content ki margin CSS variable se
  useEffect(() => {
    try {
      setCollapsed(localStorage.getItem(COLLAPSE_KEY) === "1");
    } catch {}
  }, []);
  useEffect(() => {
    document.documentElement.style.setProperty("--sidebar-w", collapsed ? "5rem" : "17rem");
  }, [collapsed]);
  const toggleCollapsed = () => {
    setCollapsed((c) => {
      try {
        localStorage.setItem(COLLAPSE_KEY, c ? "0" : "1");
      } catch {}
      return !c;
    });
  };

  // Naye orders ki ginti (OrderAlerts bhejta hai) aur logo badla
  useEffect(() => {
    const onPending = (e: Event) => setPending(Number((e as CustomEvent).detail) || 0);
    const onLogo = () => {
      setLogoOk(true);
      setLogoVer((v) => v + 1);
    };
    window.addEventListener("restroos:pending", onPending);
    window.addEventListener("restroos:logo-changed", onLogo);
    return () => {
      window.removeEventListener("restroos:pending", onPending);
      window.removeEventListener("restroos:logo-changed", onLogo);
    };
  }, []);

  // Mobile pe page badalte hi menu band
  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  // URL se seedha aaye page ki permission nahi hai toh apne home pe bhejo
  useEffect(() => {
    const current = ALL_ITEMS.find((item) => item.href === pathname);
    if (current && !canAccess(role, current.section, access)) {
      router.replace(homeFor(role, access));
    }
  }, [pathname, role, access, router]);

  // Click karte hi link highlight — page aane ka intezaar nahi
  const [clickedHref, setClickedHref] = useState<string | null>(null);
  useEffect(() => setClickedHref(null), [pathname]);

  // Link pe ungli/mouse aate hi us page ka code + data pehle se — click pe intezaar kam
  const warm = (href: string) => {
    if (href === pathname) return;
    router.prefetch(href);
    const url = PAGE_DATA[href]?.();
    if (url) prefetchApi(url);
  };

  const handleLogout = async () => {
    await fetch("/gym/api/auth/logout", { method: "POST" });
    clearPageCache();
    router.push("/login");
  };

  // Plan active nahi — sirf Subscription
  const visible = (item: Item) => (locked ? item.section === "subscription" : canAccess(role, item.section, access));
  const groups = GROUPS.map((g) => ({ ...g, items: g.items.filter(visible) })).filter((g) => g.items.length > 0);
  const canSettings = !locked && canAccess(role, "settings", access);
  const canOrder = !locked && canAccess(role, "members", access);
  // Phone pe drawer hamesha poora; chhota sirf computer pe
  const mini = collapsed && !open;

  const restName = restaurantName || "Your gym";
  const restAvatar = (size: string) =>
    logoOk ? (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={`/gym/api/restaurant/logo?v=${logoVer}`}
        alt=""
        onError={() => setLogoOk(false)}
        // Hydrate se pehle hi fail ho chuki image pe onError nahi chalta — tab bhi initials
        ref={(el) => {
          if (el?.complete && el.naturalWidth === 0) setLogoOk(false);
        }}
        className={`${size} rounded-xl object-cover border border-gray-200 bg-white shrink-0`}
      />
    ) : (
      <span className={`${size} rounded-xl bg-orange-100 text-orange-700 font-bold text-sm flex items-center justify-center shrink-0`}>
        {initials(restName)}
      </span>
    );

  const restCardInner = (
    <>
      {restAvatar("w-10 h-10")}
      {!mini && (
        <>
          <span className="min-w-0 flex-1 text-left">
            <span className="block text-sm font-semibold text-gray-900 truncate">{restName}</span>
            <span className="block text-xs text-gray-500">{logoOk || !canSettings ? "Gym" : "Add logo"}</span>
          </span>
          {canSettings && <ChevronRight className="w-4 h-4 text-gray-400" aria-hidden="true" />}
        </>
      )}
    </>
  );

  return (
    <>
      {/* Training video popup — button dabane pe, ya naye owner ko pehli baar */}
      <TrainingVideoHost apiUrl="/gym/api/tutorials" welcomeUserId={locked ? null : welcomeUserId} />

      {/* Mobile top bar */}
      <div className="md:hidden fixed top-0 inset-x-0 z-30 h-14 bg-white border-b border-gray-200 flex items-center justify-between px-4">
        <Link href={homeFor(role, access)} aria-label="Go to home" className="flex items-center gap-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/gym/logo-icon.png" alt="" className="w-8 h-8 rounded-full" />
          <span className="font-extrabold tracking-tight text-[#0B2545]">AADANT<span className="text-[#1E6FD9]">28</span></span>
        </Link>
        <div className="flex items-center gap-2">
          <TrainingVideoButton variant="topbar" />
          <button onClick={() => setOpen(true)} className="p-2 -mr-2 text-gray-700" aria-label="Open menu">
            <MenuIcon className="w-6 h-6" />
          </button>
        </div>
      </div>

      {open && <div className="md:hidden fixed inset-0 z-40 bg-black/40" onClick={() => setOpen(false)} />}

      <aside
        className={`fixed left-0 top-0 z-50 h-screen bg-white border-r border-gray-200 flex flex-col transition-[transform,width] duration-200 md:translate-x-0 ${
          open ? "translate-x-0" : "-translate-x-full"
        } ${mini ? "w-20" : "w-[17rem]"}`}
      >
        {/* Brand + chhota/bada */}
        <div className={`flex items-center gap-2 px-4 pt-3 pb-2 ${mini ? "flex-col" : ""}`}>
          <Link href={homeFor(role, access)} onClick={() => setOpen(false)} aria-label="Go to home" className="flex items-center gap-2.5 min-w-0 flex-1">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/gym/logo-icon.png" alt="" className="w-10 h-10 rounded-full shrink-0" />
            {!mini && (
              <span className="min-w-0">
                <span className="block font-extrabold text-lg leading-tight tracking-tight text-[#0B2545]">
                  AADANT<span className="text-[#1E6FD9]">28</span>
                </span>
              </span>
            )}
          </Link>
          <button
            onClick={toggleCollapsed}
            className="hidden md:flex w-9 h-9 rounded-lg border border-gray-200 items-center justify-center text-gray-500 hover:bg-gray-50"
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            title={collapsed ? "Expand" : "Collapse"}
          >
            {collapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
          </button>
          <button onClick={() => setOpen(false)} className="md:hidden w-9 h-9 flex items-center justify-center text-gray-500" aria-label="Close menu">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Restaurant card — dabao toh Settings ka logo hissa */}
        <div className="px-3">
          {canSettings ? (
            <Link
              href="/dashboard/settings#logo"
              onClick={() => setOpen(false)}
              title="Gym logo & settings"
              className={`flex items-center gap-3 rounded-xl border border-gray-200 bg-gray-50/70 hover:bg-gray-100 transition p-2 ${mini ? "justify-center" : ""}`}
            >
              {restCardInner}
            </Link>
          ) : (
            <div className={`flex items-center gap-3 rounded-xl border border-gray-200 bg-gray-50/70 p-2 ${mini ? "justify-center" : ""}`}>{restCardInner}</div>
          )}
        </div>

        <BranchSwitcher outlets={outlets} current={currentOutlet} mini={mini} />

        {/* New Order */}
        {canOrder && (
          <div className="px-3 mt-3">
            <Link
              href="/dashboard/members/new"
              onClick={() => setOpen(false)}
              title="New Member"
              className={`flex items-center rounded-xl bg-[#1E6FD9] hover:bg-[#1558B0] text-white font-semibold shadow-[0_10px_24px_-12px_rgba(30,111,217,0.9)] transition ${
                mini ? "justify-center h-10" : "justify-between pl-4 pr-1.5 h-10"
              }`}
            >
              {!mini && <span>New Member</span>}
              <span className={`flex items-center justify-center rounded-lg ${mini ? "" : "w-8 h-8 bg-white/20"}`}>
                <Plus className="w-5 h-5" />
              </span>
            </Link>
          </div>
        )}

        {/* Training video — sabko (staff bhi); popup mein khulta hai */}
        <div className="px-3 mt-3">
          <TrainingVideoButton variant="sidebar" mini={mini} onClick={() => setOpen(false)} />
        </div>

        {/* Links */}
        <nav className="flex-1 overflow-y-auto px-3 mt-3 pb-3" style={{ scrollbarWidth: "thin" }}>
          {groups.map((g) => (
            <div key={g.title} className="mt-3 first:mt-1">
              {mini ? (
                <div className="mx-auto my-2 w-6 border-t border-gray-200" />
              ) : (
                <p className="px-2 mb-1 text-[11px] font-semibold tracking-[0.12em] text-gray-400 uppercase">{g.title}</p>
              )}
              {g.items.map((item) => {
                const isActive = (clickedHref ?? pathname) === item.href;
                const Icon = item.icon;
                const isLive = item.href === "/dashboard/billing";
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    title={mini ? item.name : undefined}
                    onMouseEnter={() => warm(item.href)}
                    onFocus={() => warm(item.href)}
                    onTouchStart={() => warm(item.href)}
                    onClick={() => {
                      if (item.href !== pathname) setClickedHref(item.href);
                      setOpen(false);
                    }}
                    className={`relative flex items-center gap-3 rounded-xl my-0.5 text-sm transition ${mini ? "justify-center p-1.5" : "px-2 py-1.5"} ${
                      isActive ? "bg-[#0F2E57] text-white font-medium shadow-sm" : "text-gray-700 hover:bg-gray-100"
                    }`}
                  >
                    <span className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${isActive ? "bg-white/15 text-white" : item.tone}`}>
                      <Icon className="w-[17px] h-[17px]" strokeWidth={2} />
                    </span>
                    {!mini && <span className="truncate">{item.name}</span>}
                    {isLive && !mini && pending > 0 && (
                      <span
                        className={`ml-auto inline-flex items-center gap-1 text-[10px] font-bold rounded-full px-2 py-0.5 ${
                          pending > 0 ? "bg-red-500 text-white animate-pulse" : isActive ? "bg-white/15 text-white" : "bg-emerald-50 text-emerald-700"
                        }`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${pending > 0 ? "bg-white" : "bg-emerald-500"}`} />
                        {pending > 0 ? pending : "OK"}
                      </span>
                    )}
                    {isLive && mini && pending > 0 && (
                      <span className="absolute top-0.5 right-1.5 min-w-4 h-4 px-1 rounded-full bg-red-500 text-white text-[9px] font-bold flex items-center justify-center">{pending}</span>
                    )}
                    {!mini && !(isLive && pending > 0) && <LinkPending dark={isActive} />}
                  </Link>
                );
              })}
            </div>
          ))}
          {/* Bhasha + app — list ke saath scroll (neeche jagah na ghere) */}
          <div className="mt-4 pt-3 border-t border-gray-100 space-y-2.5">
            <DashLanguageSwitch compact={mini} />
            {!mini && <AppCard />}
          </div>
        </nav>

        {/* User */}
        <div className="border-t border-gray-200 p-3">
          <div className={`flex items-center gap-2 ${mini ? "flex-col" : ""}`}>
            <span className="w-9 h-9 rounded-full bg-[#E8F3FE] text-[#1558B0] text-xs font-bold flex items-center justify-center shrink-0" title={userName}>
              {initials(userName)}
            </span>
            {!mini && (
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-gray-900 truncate">{userName}</span>
                <span className="inline-block mt-0.5 text-[10px] font-bold tracking-wide rounded-md px-1.5 py-0.5 bg-gray-100 text-gray-600">{ROLE_LABEL[role as Role] ?? role}</span>
              </span>
            )}
            <Link
              href="/change-password"
              className="w-9 h-9 rounded-lg border border-gray-200 flex items-center justify-center text-gray-500 hover:bg-gray-50"
              aria-label="Change password"
              title="Change password"
            >
              <KeyRound className="w-4 h-4" />
            </Link>
            <button
              onClick={handleLogout}
              className="w-9 h-9 rounded-lg border border-red-200 bg-red-50 flex items-center justify-center text-red-600 hover:bg-red-100"
              aria-label="Logout"
              title="Logout"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}

// "AADANT28 app" card — app ke andar khula ho toh InstallAppButton khud chhup jaata hai, card bhi
function AppCard() {
  const [installed, setInstalled] = useState(false);
  useEffect(() => {
    setInstalled(window.matchMedia("(display-mode: standalone)").matches);
  }, []);
  if (installed) return null;
  return (
    <div className="flex items-center gap-2.5 rounded-xl border border-[#D5E7FB] bg-[#F6FAFF] px-2.5 py-2">
      <Smartphone className="w-4 h-4 text-[#1558B0] shrink-0" aria-hidden="true" />
      <span className="min-w-0 flex-1 text-xs font-semibold text-[#0B2545] truncate">AADANT28 app</span>
      <InstallAppButton variant="compact" />
    </div>
  );
}

// Click hote hi link pe chhota spinner — page khulne tak pata rahe ki kaam ho raha hai
function LinkPending({ dark }: { dark: boolean }) {
  const { pending } = useLinkStatus();
  if (!pending) return null;
  return (
    <span
      aria-hidden
      className={`ml-auto w-3.5 h-3.5 border-2 border-t-transparent rounded-full animate-spin ${dark ? "border-white/70" : "border-gray-400"}`}
    />
  );
}
