import { redirect } from "next/navigation";
import { Lock } from "lucide-react";
import { getSession } from "@/lib/auth";
import { getTeamSession } from "@/lib/team";
import { getSalesAgent } from "@/lib/sales";
import { FullLogo } from "@/components/Logo";
import { SalesLogoutButton } from "./logout-button";

export const dynamic = "force-dynamic";

// Sales page — sirf AADANT28 sales team (admin ka banaya account)
export default async function SalesPortalLayout({ children }: { children: React.ReactNode }) {
  const agent = await getSalesAgent();
  if (!agent) {
    if (!(await getSession()).userId && !(await getTeamSession()).userId) redirect("/sales/login");
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F6FAFF] p-4">
        <div className="bg-white rounded-2xl border p-8 max-w-sm text-center">
          <Lock className="w-10 h-10 mx-auto text-gray-300 mb-3" strokeWidth={1.5} aria-hidden="true" />
          <h1 className="text-xl font-bold mb-2">Sales team only</h1>
          <p className="text-gray-500 text-sm mb-6">This page is for the AADANT28 sales team. If your account was turned off, please contact the AADANT28 team.</p>
          <SalesLogoutButton dark />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F6FAFF]">
      <header className="bg-[#0F2E57] text-white">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <FullLogo iconClassName="h-8 w-8" textClassName="text-xl" />
            <span className="text-xs font-bold tracking-widest bg-[#1E6FD9] rounded-md px-2 py-1">SALES</span>
          </div>
          <div className="flex items-center gap-3 text-sm min-w-0">
            <span className="text-white/80 hidden sm:inline truncate">{agent.user.name}</span>
            <SalesLogoutButton />
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 sm:px-6 py-6">{children}</main>
    </div>
  );
}
