// Hotel ka sidebar menu
import { MonitorSmartphone, BadgePercent, BarChart3, Boxes, Building2, Globe, CalendarRange, PackageSearch, Users, Wrench, BookOpen, BedDouble, ClipboardList, CalendarCheck, CalendarDays, Clock, CreditCard, LayoutGrid, MessageSquareHeart, QrCode, Receipt, ConciergeBell, Settings, Sparkle, Store, UserCog, Wallet } from "lucide-react";
import type { NavGroup } from "./nav-types";

export const HOTEL_NAV: NavGroup[] = [
  {
    title: "Front desk",
    items: [
      { name: "Room board", href: "/dashboard", icon: LayoutGrid, section: "frontdesk", tone: "bg-blue-50 text-blue-600" },
      { name: "Bookings", href: "/dashboard/bookings", icon: CalendarDays, section: "frontdesk", tone: "bg-emerald-50 text-emerald-600" },
      { name: "Hourly stays", href: "/dashboard/hourly", icon: Clock, section: "frontdesk", tone: "bg-sky-50 text-sky-700" },
      { name: "Bills", href: "/dashboard/bills", icon: Receipt, section: "bills", tone: "bg-cyan-50 text-cyan-700" },
      { name: "Room service", href: "/dashboard/room-service", icon: ConciergeBell, section: "roomservice", tone: "bg-orange-50 text-orange-600" },
      { name: "Group bookings", href: "/dashboard/groups", icon: Users, section: "frontdesk", tone: "bg-teal-50 text-teal-600" },
      { name: "Approvals", href: "/dashboard/approvals", icon: BadgePercent, section: "frontdesk", tone: "bg-rose-50 text-rose-600" },
      { name: "Cash drawer", href: "/dashboard/cash", icon: Wallet, section: "cash", tone: "bg-lime-50 text-lime-700" },
      { name: "Housekeeping", href: "/dashboard/housekeeping", icon: Sparkle, section: "housekeeping", tone: "bg-amber-50 text-amber-600" },
    ],
  },
  {
    title: "Upkeep",
    items: [
      { name: "Maintenance", href: "/dashboard/maintenance", icon: Wrench, section: "housekeeping", tone: "bg-orange-50 text-orange-700" },
      { name: "Lost & found", href: "/dashboard/lost-found", icon: PackageSearch, section: "housekeeping", tone: "bg-cyan-50 text-cyan-700" },
      { name: "Stock", href: "/dashboard/stock", icon: Boxes, section: "housekeeping", tone: "bg-emerald-50 text-emerald-700" },
    ],
  },
  {
    title: "Reports",
    items: [
      { name: "All properties", href: "/dashboard/overview", icon: Building2, section: "reports", tone: "bg-blue-50 text-blue-700" },
      { name: "Reports", href: "/dashboard/reports", icon: BarChart3, section: "finance", tone: "bg-fuchsia-50 text-fuchsia-600" },
      { name: "Guest register", href: "/dashboard/register", icon: ClipboardList, section: "reports", tone: "bg-sky-50 text-sky-600" },
      { name: "Feedback", href: "/dashboard/feedback", icon: MessageSquareHeart, section: "reports", tone: "bg-amber-50 text-amber-600" },
    ],
  },
  {
    title: "Setup",
    items: [
      { name: "Rooms & rates", href: "/dashboard/rooms", icon: BedDouble, section: "rooms", tone: "bg-indigo-50 text-indigo-600" },
      { name: "Rate calendar", href: "/dashboard/rates", icon: CalendarRange, section: "rooms", tone: "bg-purple-50 text-purple-600" },
      { name: "Menu", href: "/dashboard/menu", icon: BookOpen, section: "menu", tone: "bg-amber-50 text-amber-600" },
      { name: "OTA sync", href: "/dashboard/channels", icon: Globe, section: "rooms", tone: "bg-sky-50 text-sky-700" },
      { name: "QR codes", href: "/dashboard/qr-codes", icon: QrCode, section: "rooms", tone: "bg-sky-50 text-sky-600" },
      { name: "My Website", href: "/dashboard/website", icon: MonitorSmartphone, section: "settings", tone: "bg-blue-50 text-blue-700" },
    ],
  },
  {
    title: "Team",
    items: [
      { name: "Staff", href: "/dashboard/staff", icon: UserCog, section: "staff", tone: "bg-violet-50 text-violet-600" },
      { name: "Attendance & Salary", href: "/dashboard/hr", icon: CalendarCheck, section: "hr", tone: "bg-lime-50 text-lime-700" },
    ],
  },
  {
    title: "Account",
    items: [
      { name: "Payments", href: "/dashboard/payments", icon: Wallet, section: "settings", tone: "bg-emerald-50 text-emerald-700" },
      { name: "Branches", href: "/dashboard/branches", icon: Store, section: "settings", tone: "bg-amber-50 text-amber-700" },
      { name: "Settings", href: "/dashboard/settings", icon: Settings, section: "settings", tone: "bg-gray-100 text-gray-600" },
      { name: "Subscription", href: "/dashboard/subscribe", icon: CreditCard, section: "subscription", tone: "bg-blue-50 text-blue-700" },
    ],
  },
];

// Sidebar ke neeche role badge — hotel wale naam
export const HOTEL_ROLE_BADGE: Record<string, string> = { CASHIER: "FRONT DESK", WAITER: "HOUSEKEEPING", KITCHEN: "STAFF", RESTAURANT: "RESTAURANT", ACCOUNTS: "ACCOUNTS" };
