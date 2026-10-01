"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const tabs = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/restaurants", label: "Restaurants" },
  { href: "/admin/trial-codes", label: "Trial Codes" },
  { href: "/admin/qr-orders", label: "QR Orders" },
  { href: "/admin/qr-products", label: "QR Print Items" },
];

export function AdminNav() {
  const pathname = usePathname();
  return (
    <nav className="mx-auto max-w-7xl px-4 sm:px-6 flex gap-1 overflow-x-auto" style={{ scrollbarWidth: "none" }}>
      {tabs.map((t) => {
        const active = t.href === "/admin" ? pathname === "/admin" : pathname.startsWith(t.href);
        return (
          <Link
            key={t.href}
            href={t.href}
            className={`whitespace-nowrap px-4 py-2.5 text-sm font-medium border-b-2 transition ${
              active ? "border-white text-white" : "border-transparent text-white/70 hover:text-white"
            }`}
          >
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
