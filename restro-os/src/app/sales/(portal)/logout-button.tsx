"use client";

import { LogOut } from "lucide-react";
import { clearPageCache } from "@/lib/page-cache";

// Sales page se logout — wapas sales login pe
export function SalesLogoutButton({ dark = false }: { dark?: boolean }) {
  const logout = async () => {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    clearPageCache();
    window.location.assign("/sales/login");
  };
  return (
    <button
      type="button"
      onClick={logout}
      className={`inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-lg text-sm font-medium transition ${
        dark ? "w-full bg-gray-900 hover:bg-gray-800 text-white" : "bg-white/10 hover:bg-white/20 text-white"
      }`}
    >
      <LogOut className="w-4 h-4" aria-hidden="true" /> Logout
    </button>
  );
}
