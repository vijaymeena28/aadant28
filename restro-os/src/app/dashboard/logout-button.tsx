"use client";

import { useRouter } from "next/navigation";

export function LogoutButton() {
  const router = useRouter();

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
  };

  return (
    <button
      onClick={handleLogout}
      className="w-full py-2.5 bg-gray-900 hover:bg-gray-800 text-white font-medium rounded-lg text-sm transition"
    >
      🚪 Logout
    </button>
  );
}
