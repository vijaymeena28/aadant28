import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { DashboardSidebar } from "./sidebar";
import { LogoutButton } from "./logout-button";
import { OrderAlerts } from "./order-alerts";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getSession();

  if (!session.userId) {
    redirect("/login");
  }

  // Role hamesha DB se — owner ne role badla ya access band kiya toh turant lagu ho
  let role = session.role || "OWNER";
  if (session.restaurantId) {
    const membership = await db.restaurantUser.findUnique({
      where: {
        userId_restaurantId: { userId: session.userId, restaurantId: session.restaurantId },
      },
      include: { user: { select: { isActive: true } } },
    });

    if (!membership || !membership.isActive || !membership.user.isActive) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-gray-50 p-4">
          <div className="bg-white rounded-2xl border p-8 max-w-sm text-center">
            <p className="text-4xl mb-3">🔒</p>
            <h1 className="text-xl font-bold mb-2">Access band hai</h1>
            <p className="text-gray-500 text-sm mb-6">
              Aapka access restaurant owner ne band kar diya hai. Unse contact karo.
            </p>
            <LogoutButton />
          </div>
        </div>
      );
    }
    role = membership.role;
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <DashboardSidebar
        userName={session.name}
        restaurantName={session.restaurantName || null}
        role={role}
      />
      <main className="md:ml-64 p-4 pt-20 md:p-6 pb-24 min-w-0">
        {children}
      </main>
      {session.restaurantId && <OrderAlerts />}
    </div>
  );
}
