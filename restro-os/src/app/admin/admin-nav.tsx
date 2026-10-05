"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

const tabs = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/restaurants", label: "Restaurants" },
  { href: "/admin/enquiries", label: "Enquiries" },
  { href: "/admin/trial-codes", label: "Trial Codes" },
  { href: "/admin/qr-orders", label: "QR Orders" },
  { href: "/admin/qr-products", label: "QR Print Items" },
  { href: "/admin/settings", label: "Settings" },
];

export function AdminNav() {
  const pathname = usePathname();
  // Naye Contact Us requests ki ginti — Enquiries tab pe badge
  const [newEnquiries, setNewEnquiries] = useState(0);
  useEffect(() => {
    const load = () =>
      fetch("/api/admin/enquiries?count=1")
        .then((r) => r.json())
        .then((j) => j.success && setNewEnquiries(j.data.count))
        .catch(() => {});
    load();
    window.addEventListener("enquiries-changed", load);
    return () => window.removeEventListener("enquiries-changed", load);
  }, []);

  return (
    <nav className="mx-auto max-w-7xl px-4 sm:px-6 flex gap-1 overflow-x-auto" style={{ scrollbarWidth: "none" }}>
      {tabs.map((t) => {
        const active = t.href === "/admin" ? pathname === "/admin" : pathname.startsWith(t.href);
        const badge = t.href === "/admin/enquiries" && newEnquiries > 0 ? newEnquiries : 0;
        return (
          <Link
            key={t.href}
            href={t.href}
            className={`whitespace-nowrap px-4 py-2.5 text-sm font-medium border-b-2 transition ${
              active ? "border-white text-white" : "border-transparent text-white/70 hover:text-white"
            }`}
          >
            {t.label}
            {badge > 0 && (
              <span className="ml-1.5 inline-flex min-w-5 h-5 px-1.5 items-center justify-center rounded-full bg-rose-500 text-white text-[11px] font-bold">
                {badge}
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}
