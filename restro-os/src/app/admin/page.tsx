"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

interface Overview {
  restaurants: number;
  activeRestaurants: number;
  expiringSoon: number;
  subscriptionRevenueThisMonth: number;
  qrOrdersToHandle: number;
  qrRevenueThisMonth: number;
}

export default function AdminHome() {
  const [d, setD] = useState<Overview | null>(null);

  useEffect(() => {
    fetch("/api/admin/overview")
      .then((r) => r.json())
      .then((j) => j.success && setD(j.data))
      .catch(() => {});
  }, []);

  if (!d) return <p className="text-gray-500 py-20 text-center">Loading...</p>;

  const cards = [
    { label: "Registered restaurants", value: d.restaurants, href: "/admin/restaurants" },
    { label: "Active plans", value: d.activeRestaurants, href: "/admin/restaurants" },
    { label: "Plans ending in 7 days", value: d.expiringSoon, href: "/admin/restaurants", warn: d.expiringSoon > 0 },
    { label: "Subscription revenue (this month)", value: `₹${d.subscriptionRevenueThisMonth.toLocaleString("en-IN")}` },
    { label: "QR orders to handle", value: d.qrOrdersToHandle, href: "/admin/qr-orders", warn: d.qrOrdersToHandle > 0 },
    { label: "QR print revenue (this month)", value: `₹${d.qrRevenueThisMonth.toLocaleString("en-IN")}` },
  ];

  return (
    <div>
      <h1 className="text-2xl font-bold text-gray-900 mb-6">Overview</h1>
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {cards.map((c) => {
          const body = (
            <div className={`bg-white rounded-xl border p-5 h-full ${c.warn ? "border-amber-300 bg-amber-50" : ""}`}>
              <p className="text-sm text-gray-500">{c.label}</p>
              <p className="text-3xl font-bold text-gray-900 mt-1">{c.value}</p>
            </div>
          );
          return c.href ? (
            <Link key={c.label} href={c.href} className="hover:shadow-md rounded-xl transition">
              {body}
            </Link>
          ) : (
            <div key={c.label}>{body}</div>
          );
        })}
      </div>
    </div>
  );
}
