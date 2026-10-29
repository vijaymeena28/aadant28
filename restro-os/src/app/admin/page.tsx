"use client";

// SHARED — admin home: Restaurant, Hotel, Billiard aur Common numbers alag sections mein
import { useEffect, useState } from "react";
import Link from "next/link";

interface Overview {
  restaurants: number;
  activeRestaurants: number;
  expiringRestaurants: number;
  hotels: number;
  activeHotels: number;
  expiringHotels: number;
  billiards: number;
  activeBilliards: number;
  expiringBilliards: number;
  gyms: number;
  activeGyms: number;
  expiringGyms: number;
  paidNotSetUp: number;
  subscriptionRevenueThisMonth: number;
  qrOrdersToHandle: number;
  qrRevenueThisMonth: number;
}

type Card = { label: string; value: string | number; href?: string; warn?: boolean };

export default function AdminHome() {
  const [d, setD] = useState<Overview | null>(null);

  useEffect(() => {
    fetch("/api/admin/overview")
      .then((r) => r.json())
      .then((j) => j.success && setD(j.data))
      .catch(() => {});
  }, []);

  if (!d) return <p className="text-gray-500 py-20 text-center">Loading...</p>;

  const sections: { title: string; cards: Card[] }[] = [
    {
      title: "Restaurants",
      cards: [
        { label: "Registered restaurants", value: d.restaurants, href: "/admin/restaurants" },
        { label: "Active plans", value: d.activeRestaurants, href: "/admin/restaurants" },
        { label: "Plans ending in 7 days", value: d.expiringRestaurants, href: "/admin/restaurants", warn: d.expiringRestaurants > 0 },
        { label: "QR orders to handle", value: d.qrOrdersToHandle, href: "/admin/qr-orders", warn: d.qrOrdersToHandle > 0 },
        { label: "QR print revenue (this month)", value: `₹${d.qrRevenueThisMonth.toLocaleString("en-IN")}` },
      ],
    },
    {
      title: "Hotels",
      cards: [
        { label: "Registered hotels", value: d.hotels, href: "/admin/hotels" },
        { label: "Active plans", value: d.activeHotels, href: "/admin/hotels" },
        { label: "Plans ending in 7 days", value: d.expiringHotels, href: "/admin/hotels", warn: d.expiringHotels > 0 },
      ],
    },
    {
      title: "Billiard clubs",
      cards: [
        { label: "Registered clubs", value: d.billiards, href: "/admin/billiards" },
        { label: "Active plans", value: d.activeBilliards, href: "/admin/billiards" },
        { label: "Plans ending in 7 days", value: d.expiringBilliards, href: "/admin/billiards", warn: d.expiringBilliards > 0 },
      ],
    },
    {
      title: "Gyms",
      cards: [
        { label: "Registered gyms", value: d.gyms, href: "/admin/gyms" },
        { label: "Active plans", value: d.activeGyms, href: "/admin/gyms" },
        { label: "Plans ending in 7 days", value: d.expiringGyms, href: "/admin/gyms", warn: d.expiringGyms > 0 },
      ],
    },
    {
      title: "Common",
      cards: [
        { label: "Subscription revenue (this month)", value: `₹${d.subscriptionRevenueThisMonth.toLocaleString("en-IN")}` },
        { label: "Paid but not set up yet", value: d.paidNotSetUp, warn: d.paidNotSetUp > 0 },
      ],
    },
  ];

  return (
    <div>
      <h1 className="text-2xl font-bold text-gray-900 mb-6">Overview</h1>
      {sections.map((s) => (
        <section key={s.title} className="mb-8">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-gray-500 mb-3">{s.title}</h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {s.cards.map((c) => {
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
        </section>
      ))}
    </div>
  );
}
