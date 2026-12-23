"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Gift, X } from "lucide-react";
import type { SeasonOffer } from "@/lib/plan-pricing";

// SHARED (chaaron apps mein same copy) — Christmas + New Year offer ki patti, dashboard ke upar, sirf owner ko.
// Offer ke dino mein hi aati hai (layout mein getSeasonOffer). X dabane pe us din ke liye chhup jaati hai.

const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;
const KEY = "season-strip-hidden";

export function SeasonStrip({ offer }: { offer: SeasonOffer }) {
  const path = usePathname();
  const [hidden, setHidden] = useState(true);

  useEffect(() => {
    const today = new Date().toDateString();
    setHidden(window.localStorage.getItem(KEY) === today || Date.now() > new Date(offer.endsAt).getTime());
  }, [offer.endsAt]);

  // Subscription page pe plan card mein offer pehle se dikhta hai
  if (hidden || path.endsWith("/dashboard/subscribe")) return null;

  const close = () => {
    try {
      window.localStorage.setItem(KEY, new Date().toDateString());
    } catch {}
    setHidden(true);
  };

  return (
    <div className="print:hidden mb-4 rounded-xl bg-gradient-to-r from-[#081A3C] to-[#0E3168] text-white px-3 py-2.5 sm:px-4 flex items-center gap-3">
      <Gift className="w-5 h-5 shrink-0 text-[#FFC94D]" aria-hidden="true" />
      <p className="flex-1 min-w-0 text-sm leading-snug">
        <b className="text-[#FFC94D]">Christmas + New Year offer:</b> Yearly plan {inr(offer.price)}{" "}
        <span className="line-through text-white/60">{inr(offer.listPrice)}</span> · {offer.percent}% off · till 2 Jan
      </p>
      <Link href="/dashboard/subscribe" className="shrink-0 rounded-lg bg-[#FFB01F] hover:bg-[#FFC94D] text-[#3A2300] text-sm font-bold px-3 py-1.5 whitespace-nowrap">
        Get offer
      </Link>
      <button type="button" onClick={close} aria-label="Hide this offer for today" className="shrink-0 p-1 rounded-md text-white/70 hover:text-white hover:bg-white/10">
        <X className="w-4 h-4" aria-hidden="true" />
      </button>
    </div>
  );
}
