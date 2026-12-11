import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { adminCodeVerified, getAdminCandidate } from "@/lib/admin";
import { maskEmail } from "@/lib/admin-code";
import { AdminCodeGate } from "./code-gate";
import { FullLogo } from "@/components/Logo";
import { LogoutButton } from "@/app/dashboard/logout-button";
import Link from "next/link";
import { AdminNav } from "./admin-nav";
import { KeyRound, Lock } from "lucide-react";

// AADANT28 app (PWA) — sirf owner/staff wale pages pe install ho sake
export const metadata: Metadata = {
  manifest: "/manifest.json",
  appleWebApp: { capable: true, title: "AADANT28", statusBarStyle: "default" },
};


export const dynamic = "force-dynamic";

// AADANT28 Admin Panel — sirf isSaasAdmin users
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  if (!session.userId) redirect("/login");

  const candidate = await getAdminCandidate();
  if (!candidate) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F6FAFF] p-4">
        <div className="bg-white rounded-2xl border p-8 max-w-sm text-center">
          <p className="text-4xl mb-3"><Lock className="w-10 h-10 mx-auto text-gray-300" strokeWidth={1.5} aria-hidden="true" /> </p>
          <h1 className="text-xl font-bold mb-2">Admin only</h1>
          <p className="text-gray-500 text-sm mb-6">This area is only for the AADANT28 team.</p>
          <LogoutButton />
        </div>
      </div>
    );
  }

  // Password sahi — ab email pe aaya code (12 ghante tak isi browser mein)
  if (!adminCodeVerified(candidate.session, candidate.user)) {
    return <AdminCodeGate email={maskEmail(candidate.user.email)} />;
  }
  const admin = candidate.user;

  return (
    <div className="min-h-screen bg-[#F6FAFF]">
      <header className="bg-[#0F2E57] text-white">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link href="/admin" aria-label="Admin overview" className="cursor-pointer">
              <FullLogo iconClassName="h-8 w-8" textClassName="text-xl" />
            </Link>
            <span className="text-xs font-bold tracking-widest bg-[#1E6FD9] rounded-md px-2 py-1">ADMIN</span>
          </div>
          <div className="flex items-center gap-4 text-sm">
            <span className="text-white/80 hidden sm:inline">{admin.email}</span>
            <a href="/change-password" className="text-white/80 hover:text-white"><KeyRound className="w-4 h-4" aria-hidden="true" /> Password</a>
            <div className="w-28">
              <LogoutButton />
            </div>
          </div>
        </div>
        <AdminNav />
      </header>
      <main className="mx-auto max-w-7xl px-4 sm:px-6 py-6">{children}</main>
    </div>
  );
}
