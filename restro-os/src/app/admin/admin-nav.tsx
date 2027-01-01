"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

// Restaurant / Hotel / Billiard / Common — alag groups, taaki pata rahe kaunsa page kiska hai
const groups: { title: string | null; tabs: { href: string; label: string }[] }[] = [
  { title: null, tabs: [{ href: "/admin", label: "Overview" }] },
  {
    title: "Restaurant",
    tabs: [
      { href: "/admin/restaurants", label: "Restaurants" },
      { href: "/admin/qr-orders", label: "QR Orders" },
      { href: "/admin/qr-products", label: "QR Print Items" },
    ],
  },
  { title: "Hotel", tabs: [{ href: "/admin/hotels", label: "Hotels" }] },
  { title: "Billiard", tabs: [{ href: "/admin/billiards", label: "Billiard Clubs" }] },
  { title: "Gym", tabs: [{ href: "/admin/gyms", label: "Gyms" }] },
  {
    title: "Common",
    tabs: [
      { href: "/admin/signups", label: "New Signups" },
      { href: "/admin/enquiries", label: "Enquiries" },
      { href: "/admin/whatsapp", label: "WhatsApp" },
      { href: "/admin/subscriptions", label: "Subscriptions" },
      { href: "/admin/plans", label: "Plans" },
      { href: "/admin/coupons", label: "Coupons" },
      { href: "/admin/trial-codes", label: "Trial Codes" },
      { href: "/admin/sales", label: "Sales Team" },
      { href: "/admin/team", label: "Team" },
      { href: "/admin/careers", label: "Careers" },
      { href: "/admin/settings", label: "Settings" },
    ],
  },
];

export function AdminNav() {
  const pathname = usePathname();
  // Naye Contact Us requests ki ginti — Enquiries tab pe badge
  const [newEnquiries, setNewEnquiries] = useState(0);
  // WhatsApp API number pe naye (bina dekhe) message — WhatsApp tab pe badge
  const [newWhatsApp, setNewWhatsApp] = useState(0);
  useEffect(() => {
    const load = () =>
      fetch("/api/admin/whatsapp?count=1")
        .then((r) => r.json())
        .then((j) => j.success && setNewWhatsApp(j.data.count))
        .catch(() => {});
    load();
    const t = setInterval(load, 60000);
    window.addEventListener("whatsapp-changed", load);
    return () => {
      clearInterval(t);
      window.removeEventListener("whatsapp-changed", load);
    };
  }, []);
  // Careers page se aayi nayi job applications — Careers tab pe badge
  const [newApplications, setNewApplications] = useState(0);
  useEffect(() => {
    const load = () =>
      fetch("/api/admin/careers?count=1")
        .then((r) => r.json())
        .then((j) => j.success && setNewApplications(j.data.count))
        .catch(() => {});
    load();
    window.addEventListener("careers-changed", load);
    return () => window.removeEventListener("careers-changed", load);
  }, []);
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
      {groups.map((g) => (
        <div key={g.title ?? "home"} className="flex items-end shrink-0">
          {g.title && (
            <span className="self-center ml-3 mr-1 pl-3 border-l border-white/20 text-[10px] font-bold uppercase tracking-wider text-white/45">{g.title}</span>
          )}
      {g.tabs.map((t) => {
        const active = t.href === "/admin" ? pathname === "/admin" : pathname.startsWith(t.href);
        const badge = t.href === "/admin/enquiries" ? newEnquiries : t.href === "/admin/whatsapp" ? newWhatsApp : t.href === "/admin/careers" ? newApplications : 0;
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
        </div>
      ))}
    </nav>
  );
}
