import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, ShieldCheck, TrendingUp } from "lucide-react";
import { FullLogo } from "@/components/Logo";
import { DEMO_NOTE, DemoCards } from "@/components/team/demo-cards";
import { getTeamUser } from "@/lib/team";
import { teamRoleLabel } from "@/lib/team-roles";
import { TeamLogoutButton, TeamPasswordForm } from "./team-client";

export const dynamic = "force-dynamic";

const PROBLEM: Record<string, string> = {
  busy: "Too many tries. Please wait a few minutes and try again.",
  ticket: "That demo link has expired. Please click “Open demo” again.",
  notready: "This demo is not ready yet. Please ask the AADANT28 team to create it.",
  error: "Something went wrong. Please try again.",
};

// Team ka ghar — charon demo ek jagah; admin ko Admin panel, sales partner ko Sales panel ka raasta bhi
export default async function TeamHome({ searchParams }: { searchParams: Promise<{ problem?: string }> }) {
  const user = await getTeamUser();
  if (!user) redirect("/team/login");
  const problem = PROBLEM[(await searchParams).problem ?? ""];
  const role = user.isAdmin ? "Admin" : user.member ? teamRoleLabel(user.member.role) : "Sales Partner";

  return (
    <div className="min-h-screen bg-[#F6FAFF]">
      <header className="bg-[#0F2E57] text-white">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <FullLogo iconClassName="h-8 w-8" textClassName="text-xl" />
            <span className="text-xs font-bold tracking-widest bg-[#1E6FD9] rounded-md px-2 py-1">TEAM</span>
          </div>
          <TeamLogoutButton />
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 sm:px-6 py-6 grid gap-6">
        {user.mustChangePassword ? (
          <div className="max-w-md w-full mx-auto">
            <h1 className="text-2xl font-bold text-[#0B2545] mb-1">Welcome, {user.name}!</h1>
            <p className="text-gray-500 mb-5">Please set your own password first. Use the password the AADANT28 team gave you as the current password.</p>
            <TeamPasswordForm />
          </div>
        ) : (
          <>
            <div>
              <h1 className="text-2xl font-bold text-[#0B2545]">Hello, {user.name}</h1>
              <p className="text-gray-500">{role} · {user.email}</p>
            </div>
            {problem && (
              <p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                {problem}
              </p>
            )}
            <section>
              <h2 className="text-lg font-bold text-[#0B2545]">Demo accounts</h2>
              <p className="mt-1 mb-4 max-w-3xl text-sm text-gray-500">{DEMO_NOTE}</p>
              <DemoCards />
            </section>
            {(user.sales || user.isAdmin) && (
              <section className="grid gap-4 sm:grid-cols-2">
                {user.sales && (
                  <Link href="/sales" className="flex items-center gap-3 rounded-2xl border border-[#D5E7FB] bg-white p-5 hover:bg-[#E8F3FE]">
                    <TrendingUp className="h-6 w-6 text-[#1E6FD9]" aria-hidden="true" />
                    <span className="flex-1">
                      <span className="block font-bold text-[#0B2545]">My sales panel</span>
                      <span className="block text-sm text-gray-500">Your code, clients and commission</span>
                    </span>
                    <ArrowRight className="h-5 w-5 text-gray-400" aria-hidden="true" />
                  </Link>
                )}
                {user.isAdmin && (
                  <form method="post" action="/api/team/admin">
                    <button type="submit" className="flex w-full items-center gap-3 rounded-2xl border border-[#D5E7FB] bg-white p-5 text-left hover:bg-[#E8F3FE]">
                      <ShieldCheck className="h-6 w-6 text-[#1E6FD9]" aria-hidden="true" />
                      <span className="flex-1">
                        <span className="block font-bold text-[#0B2545]">Admin panel</span>
                        <span className="block text-sm text-gray-500">Vacancies, team, sales and businesses</span>
                      </span>
                      <ArrowRight className="h-5 w-5 text-gray-400" aria-hidden="true" />
                    </button>
                  </form>
                )}
              </section>
            )}
          </>
        )}
      </main>
    </div>
  );
}
