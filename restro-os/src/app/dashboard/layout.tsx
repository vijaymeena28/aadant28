import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { getSession, sessionIsCurrent } from "@/lib/auth";
import { db } from "@/lib/db";
import { DashboardSidebar } from "./sidebar";
import { LogoutButton } from "./logout-button";
import { OrderAlerts } from "./order-alerts";
import { userHasAccess } from "@/lib/subscription";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getSession();

  if (!session.userId) {
    redirect("/login");
  }

  // Password kahin aur badla gaya — is device ko dobara login karna hoga
  const me = await db.user.findUnique({ where: { id: session.userId }, select: { sessionVersion: true } });
  if (!me || !sessionIsCurrent(session, me)) {
    redirect("/login");
  }

  // Role hamesha DB se — owner ne role badla ya access band kiya toh turant lagu ho
  let role = session.role || "OWNER";
  let accessUser: { email: string; isSaasAdmin: boolean } | undefined;
  if (session.restaurantId) {
    const membership = await db.restaurantUser.findUnique({
      where: {
        userId_restaurantId: { userId: session.userId, restaurantId: session.restaurantId },
      },
      include: { user: { select: { isActive: true, email: true, isSaasAdmin: true } } },
    });

    if (!membership || !membership.isActive || !membership.user.isActive) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-gray-50 p-4">
          <div className="bg-white rounded-2xl border p-8 max-w-sm text-center">
            <p className="text-4xl mb-3">🔒</p>
            <h1 className="text-xl font-bold mb-2">Access Disabled</h1>
            <p className="text-gray-500 text-sm mb-6">
              Your access has been disabled by the restaurant owner. Please contact them for help.
            </p>
            <LogoutButton />
          </div>
        </div>
      );
    }
    role = membership.role;
    accessUser = membership.user;
  }

  // Subscription — bina active plan ke sirf Subscription page khulta hai
  const hasAccess = await userHasAccess(session.userId, session.restaurantId, accessUser);
  if (!hasAccess) {
    if (role !== "OWNER") {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#F6FAFF] p-4">
          <div className="bg-white rounded-2xl border border-[#D5E7FB] p-8 max-w-sm text-center">
            <p className="text-4xl mb-3">⏳</p>
            <h1 className="text-xl font-bold mb-2">Subscription Expired</h1>
            <p className="text-gray-500 text-sm mb-6">
              This restaurant&apos;s plan has expired. Please ask the owner to renew it to continue.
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

  return (
    <div className="min-h-screen bg-gray-50">
      <DashboardSidebar
        userName={session.name}
        restaurantName={session.restaurantName || null}
        role={role}
        locked={!hasAccess}
      />
      <main className="md:ml-64 p-4 pt-20 md:p-6 pb-24 min-w-0">
        {children}
      </main>
      {session.restaurantId && hasAccess && <OrderAlerts />}
    </div>
  );
}
