"use client";

import { useEffect, useState } from "react";
import { Timer } from "lucide-react";

// Har 30 sec re-render — timer aur "laal card" bina naye data ke bhi aage badhein
export function useNow(everyMs = 30_000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), everyMs);
    return () => clearInterval(t);
  }, [everyMs]);
  return now;
}

export const KITCHEN_ACTIVE = ["NEW", "ACCEPTED", "PREPARING"];

export function minutesSince(iso: string, now: number) {
  return Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60_000));
}

// Order kitchen mein der se pada hai? (limit 0 = alert band)
export function isLate(status: string, createdAt: string, limit: number, now: number) {
  return limit > 0 && KITCHEN_ACTIVE.includes(status) && minutesSince(createdAt, now) >= limit;
}

// "8 min" — der ho toh laal "Late · 17 min"
export function KitchenTimer({ createdAt, late, now }: { createdAt: string; late: boolean; now: number }) {
  const m = minutesSince(createdAt, now);
  return (
    <span
      className={`inline-flex items-center gap-1 text-xs font-bold rounded-full px-2 py-0.5 ${late ? "bg-red-600 text-white animate-pulse" : "bg-white text-gray-600 border"}`}
      title="Time since the order was placed"
    >
      <Timer className="w-3.5 h-3.5" aria-hidden="true" />
      {late ? `Late · ${m} min` : `${m} min`}
    </span>
  );
}
