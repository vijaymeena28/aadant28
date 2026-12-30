// hotel-os dashboard ka dhaancha — login, plan check, sidebar
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { getSession, sessionIsCurrent } from "@/lib/auth";
import { db } from "@/lib/db";
import { DashboardSidebar } from "./sidebar";
import { trainingWelcomeFor } from "@/lib/tutorials";
import { LogoutButton } from "./logout-button";
import { PRODUCT } from "@/lib/product";
import { canAccess } from "@/lib/permissions";
import { RequestAlerts } from "./request-alerts";
import { DashTranslator } from "./dash-language";
import { canGiveDiscount } from "@/lib/hotel/discount";
import { userHasAccess } from "@/lib/subscription";
import { getMembership } from "@/lib/api";
import { resolveOutlet, type OutletInfo } from "@/lib/outlets";
import { Hourglass, Lock } from "lucide-react";
import { DemoBar } from "@/components/demo-bar";
import { SeasonStrip } from "@/components/season-strip";
import { getSeasonOffer } from "@/lib/plan-pricing";

// AADANT28 app (PWA) — sirf owner/staff wale pages pe install ho sake
export const metadata: Metadata = {
  manifest: "/hotel/manifest.json",
  appleWebApp: { capable: true, title: "AADANT28 Hotel", statusBarStyle: "default" },
};


export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getSession();

  if (!session.userId) {
    redirect("/login");
  }

  // Role/access/password-version ek hi (30 sec cached) lookup se — har page pe 3 alag queries nahi.
  // Owner ne role badla / access band kiya / password badla toh max 30 sec mein lagu.
  let role = session.role || "OWNER";
  let accessUser: { email: string; isSaasAdmin: boolean } | undefined;
  // Multi-branch — abhi chal rahi branch aur (owner/manager ke liye) badalne ki list
  let outlet: OutletInfo | null = null;
  let outlets: OutletInfo[] = [];
  let outletLocked = false;
  if (session.restaurantId) {
    const membership = await getMembership(session.userId, session.restaurantId);

    // Password kahin aur badla gaya — is device ko dobara login karna hoga
    if (membership && !sessionIsCurrent(session, membership.user)) {
      redirect("/login");
    }

    if (!membership || !membership.isActive || !membership.user.isActive) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-gray-50 p-4">
          <div className="bg-white rounded-2xl border p-8 max-w-sm text-center">
            <p className="text-4xl mb-3"><Lock className="w-10 h-10 mx-auto text-gray-300" strokeWidth={1.5} aria-hidden="true" /> </p>
            <h1 className="text-xl font-bold mb-2">Access Disabled</h1>
            <p className="text-gray-500 text-sm mb-6">
              Your access has been disabled by the hotel owner. Please contact them for help.
            </p>
            <LogoutButton />
          </div>
        </div>
      );
    }
    role = membership.role;
    accessUser = membership.user;
    const r = await resolveOutlet(session.restaurantId, { assigned: membership.outletId, chosen: session.outletId });
    outlet = r.outlet;
    outlets = r.all;
    outletLocked = !!membership.outletId;
  } else {
    // Session mein hotel nahi — sirf password version check
    const me = await db.user.findUnique({ where: { id: session.userId }, select: { sessionVersion: true } });
    if (!me || !sessionIsCurrent(session, me)) {
      redirect("/login");
    }
    const path = (await headers()).get("x-pathname") || "";
    if (!path.startsWith("/dashboard/setup") && !path.startsWith("/dashboard/subscribe")) {
      // Hotel bana hua hai par session purana — cookie route handler bharta hai; warna setup
      const has = await db.restaurantUser.findFirst({
        where: { userId: session.userId, isActive: true, restaurant: { businessType: PRODUCT } },
        select: { id: true },
      });
      if (has) redirect("/api/auth/refresh-session");
      // Hotel nahi hai — sabko (admin ko bhi) "Naya hotel banao"; admin panel ka link setup page pe
      redirect("/dashboard/setup");
    }
  }

  // Subscription — bina active plan ke sirf Subscription page khulta hai
  // Har branch ka plan alag — chuni hui branch ka dekho
  const hasAccess = await userHasAccess(session.userId, session.restaurantId, accessUser, outlet);
  if (!hasAccess) {
    if (role !== "OWNER") {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#F6FAFF] p-4">
          <div className="bg-white rounded-2xl border border-[#D5E7FB] p-8 max-w-sm text-center">
            <p className="text-4xl mb-3"><Hourglass className="w-10 h-10 mx-auto text-gray-300" strokeWidth={1.5} aria-hidden="true" /> </p>
            <h1 className="text-xl font-bold mb-2">Subscription Expired</h1>
            <p className="text-gray-500 text-sm mb-6">
              This hotel&apos;s plan has expired. Please ask the owner to renew it to continue.
            </p>
            <LogoutButton />
          </div>
        </div>
      );
    }
    const path = (await headers()).get("x-pathname") || "";
    if (!path.startsWith("/dashboard/subscribe")) {
      redirect("/dashboard/subscribe");
    }
  }

  // Discount manzoor karne wala — Approvals menu + alarm
  const canApprove =
    !!session.restaurantId && hasAccess && (await canGiveDiscount({ role, userId: session.userId, restaurantId: session.restaurantId }));

  // Naya owner (register ke baad, setup ho chuka) — pehli baar Training video ka popup
  const welcomeUserId = session.demo ? null : await trainingWelcomeFor(session.userId, role, !!session.restaurantId && hasAccess);

  const seasonOffer = getSeasonOffer();

  return (
    <div className="min-h-screen bg-gray-50">
      <DashboardSidebar
        welcomeUserId={welcomeUserId}
        canApprove={canApprove}
        userName={session.name}
        restaurantName={session.restaurantName || null}
        role={role}
        locked={!hasAccess}
        outlets={outletLocked ? [] : outlets.map((o) => ({ id: o.id, name: o.name }))}
        currentOutlet={outlet ? { id: outlet.id, name: outlet.name } : null}
      />
      <main className="md:ml-[var(--sidebar-w,17rem)] md:transition-[margin] md:duration-200 p-4 pt-20 md:p-6 pb-24 min-w-0">
        {/* Christmas + New Year offer ki patti — sirf owner ko, offer ke dino mein */}
        {role === "OWNER" && seasonOffer && !session.demo && <SeasonStrip offer={seasonOffer} />}
        {/* AADANT28 team ka common demo account */}
        {session.demo && <DemoBar />}
        {children}
      </main>
      {session.restaurantId && hasAccess && (canAccess(role, "frontdesk") || canAccess(role, "housekeeping")) && (
        <RequestAlerts bookings={canAccess(role, "frontdesk")} service={canAccess(role, "housekeeping")} discounts={canApprove} />
      )}
      <DashTranslator />
    </div>
  );
}
