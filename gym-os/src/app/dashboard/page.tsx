import { redirect } from "next/navigation";
import Link from "next/link";
import { getSession } from "@/lib/auth";
import { PRODUCT } from "@/lib/product";
import { db } from "@/lib/db";
import { canAccess, homeFor } from "@/lib/permissions";
import { resolveOutlet } from "@/lib/outlets";
import { gymOverview } from "@/lib/gym-overview";
import { inr } from "@/lib/gym-shared";
import { DashLists } from "./dash-lists";
import { AlertTriangle, ArrowRight, CalendarClock, ClipboardList, FileUp, IndianRupee, QrCode, ScanLine, Star, UserPlus, Users, Wallet } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const session = await getSession();
  if (!session.userId) redirect("/login");

  const membership = await db.restaurantUser.findFirst({
    // Sirf gym — usi account ka restaurant/hotel apni app mein khulta hai
    where: { userId: session.userId, isActive: true, restaurant: { businessType: PRODUCT } },
    include: { restaurant: true },
  });
  if (!membership) redirect("/dashboard/setup");
  if (!session.restaurantId) redirect("/api/auth/refresh-session");
  const access = membership.customAccess ? membership.access : null;
  if (!canAccess(membership.role, "dashboard", access)) redirect(homeFor(membership.role, access));

  const gym = membership.restaurant;
  const branch = await resolveOutlet(gym.id, { assigned: membership.outletId, chosen: session.outletId });
  const o = await gymOverview(gym.id, branch.outlet?.id ?? "");
  const c = o.counts;

  const stats = [
    { label: "Active members", value: String(c.active), sub: `${c.members} total · ${c.frozen} frozen`, icon: Users, tone: "bg-blue-50 text-blue-700", href: "/dashboard/members?tab=active" },
    { label: "Came today", value: String(c.todayVisits), sub: `${c.newToday} new joining today`, icon: ScanLine, tone: "bg-emerald-50 text-emerald-700", href: "/dashboard/attendance" },
    { label: "Today's collection", value: inr(c.todayCollection), sub: `${c.todayPayments} payments · month ${inr(c.monthCollection)}`, icon: IndianRupee, tone: "bg-violet-50 text-violet-700", href: "/dashboard/billing" },
    { label: "Pending dues", value: inr(c.duesTotal), sub: `${o.dues.length} members`, icon: Wallet, tone: "bg-red-50 text-red-700", href: "/dashboard/members?tab=dues" },
  ];

  return (
    <div className="max-w-6xl">
      <h1 className="text-2xl font-bold text-gray-900 mb-1">Dashboard</h1>
      <p className="text-gray-500 mb-6">
        Welcome back to {gym.name}
        {branch.all.length > 1 && branch.outlet && <span className="font-semibold text-amber-700"> · {branch.outlet.name}</span>}
      </p>

      {/* Pehli baar — kya karna hai */}
      {c.planCount === 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 mb-6">
          <p className="font-semibold text-amber-800">Let&apos;s set up your gym</p>
          <div className="flex flex-wrap gap-2 mt-2">
            <Link href="/dashboard/plans" className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border text-sm font-medium"><ClipboardList className="w-4 h-4" />1. Add plans</Link>
            <Link href="/dashboard/import" className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border text-sm font-medium"><FileUp className="w-4 h-4" />2. Import old members (Excel)</Link>
            <Link href="/dashboard/qr" className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border text-sm font-medium"><QrCode className="w-4 h-4" />3. Print counter QR</Link>
          </div>
        </div>
      )}

      {(c.pendingPayments > 0 || c.newReviews > 0) && (
        <div className="grid sm:grid-cols-2 gap-3 mb-6">
          {c.pendingPayments > 0 && (
            <Link href="/dashboard/billing" className="flex items-center gap-3 bg-red-50 border border-red-200 rounded-xl p-4 hover:bg-red-100">
              <AlertTriangle className="w-5 h-5 text-red-600" />
              <span className="text-sm font-semibold text-red-700">{c.pendingPayments} UPI payment{c.pendingPayments > 1 ? "s" : ""} from members — check your bank and confirm</span>
            </Link>
          )}
          {c.newReviews > 0 && (
            <Link href="/dashboard/engage" className="flex items-center gap-3 bg-yellow-50 border border-yellow-200 rounded-xl p-4 hover:bg-yellow-100">
              <Star className="w-5 h-5 text-yellow-600" />
              <span className="text-sm font-semibold text-yellow-800">{c.newReviews} new review{c.newReviews > 1 ? "s" : ""} from members</span>
            </Link>
          )}
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
        {stats.map((s) => (
          <Link key={s.label} href={s.href} className="bg-white rounded-xl border border-gray-200 p-4 hover:shadow-sm transition">
            <span className={`w-9 h-9 rounded-lg flex items-center justify-center ${s.tone}`}>
              <s.icon className="w-5 h-5" />
            </span>
            <p className="text-xs text-gray-500 mt-3">{s.label}</p>
            <p className="text-2xl font-bold text-gray-900">{s.value}</p>
            <p className="text-[11px] text-gray-400 mt-0.5">{s.sub}</p>
          </Link>
        ))}
      </div>

      <div className="flex flex-wrap gap-2 mb-6">
        <Link href="/dashboard/members/new" className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#1E6FD9] text-white rounded-lg text-sm font-semibold hover:bg-[#1558B0]"><UserPlus className="w-4 h-4" />New member</Link>
        <Link href="/dashboard/attendance" className="inline-flex items-center gap-2 px-4 py-2.5 bg-emerald-50 text-emerald-700 rounded-lg text-sm font-medium"><ScanLine className="w-4 h-4" />Check-in</Link>
        <Link href="/dashboard/inquiries" className="inline-flex items-center gap-2 px-4 py-2.5 bg-orange-50 text-orange-700 rounded-lg text-sm font-medium"><CalendarClock className="w-4 h-4" />Inquiries</Link>
        <Link href="/dashboard/reports" className="inline-flex items-center gap-2 px-4 py-2.5 bg-gray-100 text-gray-700 rounded-lg text-sm font-medium">Reports <ArrowRight className="w-4 h-4" /></Link>
      </div>

      <DashLists
        gymName={gym.name}
        renewalOffer={o.settings.renewalOffer}
        reminderDays={o.settings.reminderDays}
        riskDays={o.settings.riskDays}
        expiring={o.expiring.slice(0, 10)}
        expired={o.expired.slice(0, 10)}
        dues={o.dues.slice(0, 10)}
        risk={o.risk.slice(0, 10)}
        celebrations={o.celebrations}
        followUps={o.followUps.map((f) => ({ ...f, followUpAt: f.followUpAt?.toISOString() ?? null }))}
        counts={{ expiring: o.expiring.length, expired: o.expired.length, dues: o.dues.length, risk: o.risk.length }}
      />
    </div>
  );
}
