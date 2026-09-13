import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { DashboardSidebar } from "./sidebar";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getSession();

  if (!session.userId) {
    redirect("/login");
  }

  return (
    <div className="min-h-screen flex bg-gray-50">
      <DashboardSidebar
        userName={session.name}
        restaurantName={session.restaurantName || null}
        role={session.role || "OWNER"}
      />
      <main className="flex-1 ml-64 p-6">
        {children}
      </main>
    </div>
  );
}