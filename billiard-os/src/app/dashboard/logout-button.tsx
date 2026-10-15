"use client";

import { useRouter } from "next/navigation";
import { clearPageCache } from "@/lib/page-cache";
import { LogOut } from "lucide-react";

export function LogoutButton() {
  const router = useRouter();

  const handleLogout = async () => {
    await fetch("/billiard/api/auth/logout", { method: "POST" });
    clearPageCache();
    router.push("/login");
  };

  return (
    <button
      onClick={handleLogout}
      className="w-full py-2.5 bg-gray-900 hover:bg-gray-800 text-white font-medium rounded-lg text-sm transition"
    >
      <LogOut className="w-4 h-4" aria-hidden="true" /> Logout
    </button>
  );
}
