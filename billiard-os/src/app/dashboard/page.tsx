import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { PRODUCT } from "@/lib/product";
import { db } from "@/lib/db";
import { startOfToday } from "@/lib/time";
import { canAccess, homeFor } from "@/lib/permissions";
import { isLow } from "@/lib/inventory";
import Link from "next/link";
import { Suspense } from "react";
import { StatCards, type Stat } from "./stat-cards";
import { RoiCard } from "@/components/roi-card";
import { PrepCard } from "@/components/prep-card";
import { getPrepForecast } from "@/lib/forecast";
import { getRoiStats } from "@/lib/insights";
import { resolveOutlet } from "@/lib/outlets";
import { ArrowRight, BellRing, BookOpen, QrCode, ReceiptText, Settings, TriangleAlert } from "lucide-react";

export const dynamic = "force-dynamic";

async function PrepSlot({ restaurantId }: { restaurantId: string }) {
  const f = await getPrepForecast(restaurantId).catch(() => null);
  return f ? <PrepCard f={f} /> : null;
}

async function RoiSlot({ restaurantId }: { restaurantId: string }) {
  const roi = await getRoiStats(restaurantId).catch(() => null);
  return roi ? <RoiCard roi={roi} /> : null;
}

export default async function DashboardPage() {
  const session = await getSession();

  if (!session.userId) {
    redirect("/login");
  }

  // Check restaurant
  const restaurantUser = await db.restaurantUser.findFirst({
    // Sirf billiard — usi account ka restaurant/hotel apni app mein khulta hai
    where: { userId: session.userId, isActive: true, restaurant: { businessType: PRODUCT } },
    include: { restaurant: true },
  });

  if (!restaurantUser) redirect("/dashboard/setup");

  const restaurant = restaurantUser.restaurant;

  // Session mein restaurant nahi — cookie yahan nahi likh sakte, route handler se bharo
  if (!session.restaurantId) {
    redirect("/api/auth/refresh-session");
  }

  // Kitchen/Waiter ko seedha unke page pe bhejo
  if (!canAccess(restaurantUser.role, "dashboard")) {
    redirect(homeFor(restaurantUser.role));
  }

  // Chuni hui branch — dashboard ke numbers isi ke
  const branch = await resolveOutlet(restaurant.id, { assigned: restaurantUser.outletId, chosen: session.outletId });
  const outletId = branch.outlet?.id ?? "";
  const since = startOfToday();
  // Sab ek saath — kam stock wali query bhi isi batch mein (pehle alag se baad mein chalti thi)
  const showStock = canAccess(restaurantUser.role, "inventory");
  // ROI + kal ki tayari (bhaari) — owner/manager ko; page inka intezaar nahi karta (Suspense se baad mein aate hain)
  const showInsights = canAccess(restaurantUser.role, "insights");
  const [statusCounts, orderTotals, invoiceTotals, openTables, stockItems, outletRow] = await Promise.all([
    db.order.groupBy({
      by: ["status"],
      where: { restaurantId: restaurant.id, outletId, createdAt: { gte: since } },
      _count: true,
    }),
    db.order.aggregate({
      where: { restaurantId: restaurant.id, outletId, createdAt: { gte: since }, status: { notIn: ["CANCELLED", "AWAITING_PAYMENT"] } },
      _sum: { total: true },
    }),
    db.invoice.aggregate({
      where: { restaurantId: restaurant.id, outletId, createdAt: { gte: since } },
      _sum: { total: true },
      _count: true,
    }),
    db.diningSession.count({ where: { restaurantId: restaurant.id, outletId, status: "ACTIVE" } }),
    showStock
      ? db.stockItem.findMany({
          where: { restaurantId: restaurant.id, isActive: true, lowStockLevel: { gt: 0 } },
          select: { name: true, currentQty: true, lowStockLevel: true },
        })
      : Promise.resolve([]),
    outletId ? db.outlet.findUnique({ where: { id: outletId }, select: { staffSeeSales: true } }) : Promise.resolve(null),
  ]);
  // Aaj ka collection — owner ko hamesha; staff ko tabhi jab owner ne Game Tables → Setup mein haan kiya ho
  const showSales = restaurantUser.role === "OWNER" || !!outletRow?.staffSeeSales;

  const countOf = (...statuses: string[]) =>
    statusCounts.filter((s) => statuses.includes(s.status)).reduce((sum, s) => sum + s._count, 0);

  const totalOrders = countOf("NEW", "ACCEPTED", "PREPARING", "READY", "COMPLETED");
  const pending = countOf("NEW", "ACCEPTED", "PREPARING");
  const collected = Number(invoiceTotals._sum.total || 0);
  const orderValue = Number(orderTotals._sum.total || 0);

  // Inventory: kam stock wale items (alert level set ho tab)
  const lowStock = stockItems.filter(isLow);

  const stats: Stat[] = [
    { key: "orders", label: "Today's Orders", value: String(totalOrders), sub: `${countOf("CANCELLED")} cancelled`, color: "bg-[#E8F3FE] text-[#1558B0]" },
    ...(showSales
      ? [{ key: "collected" as const, label: "Collected", value: `₹${collected.toFixed(0)}`, sub: `${invoiceTotals._count} bills • ₹${orderValue.toFixed(0)} ordered`, color: "bg-emerald-50 text-emerald-700" }]
      : []),
    { key: "kitchen", label: "In Kitchen", value: String(pending), sub: `${countOf("READY")} ready to serve`, color: "bg-amber-50 text-amber-700" },
    { key: "tables", label: "Open Tables", value: String(openTables), sub: "bill pending", color: "bg-indigo-50 text-indigo-700" },
  ];

  return (
    <div>
      <h1 className="text-2xl font-bold text-gray-900 mb-1">Dashboard</h1>
      <p className="text-gray-500 mb-8">
        Welcome back to {restaurant.name}
        {branch.all.length > 1 && branch.outlet && <span className="font-semibold text-amber-700"> · {branch.outlet.name}</span>}
      </p>

      {/* Card dabao toh side panel mein poori list */}
      <StatCards stats={stats} />

      {showInsights && showSales && (
        <Suspense fallback={null}>
          <PrepSlot restaurantId={restaurant.id} />
        </Suspense>
      )}
      {showInsights && showSales && (
        <Suspense fallback={null}>
          <RoiSlot restaurantId={restaurant.id} />
        </Suspense>
      )}

      {lowStock.length > 0 && (
        <Link href="/dashboard/inventory" className="block bg-red-50 border border-red-200 rounded-xl p-4 mb-6 hover:bg-red-100 transition">
          <p className="font-semibold text-red-700 flex items-center gap-2">
            <TriangleAlert className="w-4 h-4" /> {lowStock.length} item{lowStock.length > 1 ? "s are" : " is"} low on stock
          </p>
          <p className="text-sm text-red-600 mt-0.5">
            {lowStock.slice(0, 5).map((i) => i.name).join(", ")}
            {lowStock.length > 5 ? ` +${lowStock.length - 5} more` : ""} — tap to open Inventory
          </p>
        </Link>
      )}

      <div className="bg-white rounded-xl border border-gray-200 p-6">
        <h2 className="font-semibold text-gray-900 mb-4 flex items-center gap-2">
          Quick Actions <ArrowRight className="w-4 h-4 text-gray-400" />
        </h2>
        <div className="flex flex-wrap gap-3">
          <Link href="/dashboard/orders" className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#1E6FD9] text-white rounded-lg text-sm font-medium hover:bg-[#1558B0] transition"><BellRing className="w-4 h-4" />View Orders</Link>
          <Link href="/dashboard/billing" className="inline-flex items-center gap-2 px-4 py-2.5 bg-indigo-50 text-indigo-700 rounded-lg text-sm font-medium hover:bg-indigo-100 transition"><ReceiptText className="w-4 h-4" />Billing</Link>
          {canAccess(restaurantUser.role, "menu") && (
            <Link href="/dashboard/menu" className="inline-flex items-center gap-2 px-4 py-2.5 bg-sky-50 text-sky-700 rounded-lg text-sm font-medium hover:bg-sky-100 transition"><BookOpen className="w-4 h-4" />Manage Menu</Link>
          )}
          {canAccess(restaurantUser.role, "tables") && (
            <Link href="/dashboard/tables" className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#E8F3FE] text-[#1558B0] rounded-lg text-sm font-medium hover:bg-[#DCEBFC] transition"><QrCode className="w-4 h-4" />Manage Tables</Link>
          )}
          {canAccess(restaurantUser.role, "settings") && (
            <Link href="/dashboard/settings" className="inline-flex items-center gap-2 px-4 py-2.5 bg-slate-100 text-slate-700 rounded-lg text-sm font-medium hover:bg-slate-200 transition"><Settings className="w-4 h-4" />Settings</Link>
          )}
        </div>
      </div>
    </div>
  );
}
