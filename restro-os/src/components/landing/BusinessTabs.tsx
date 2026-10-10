"use client";

import { useEffect, useState } from "react";
import { BedDouble, UtensilsCrossed } from "lucide-react";

type Tab = "restaurant" | "hotel";
export const BUSINESS_TAB_EVENT = "aadant28:business-tab";

// Header ke neeche do bade option — Restaurant (yahi app) / Hotel (alag app hotel-os, aadant28.in/hotel; landing HotelSection)
export function BusinessTabs({ restaurant, hotel }: { restaurant: React.ReactNode; hotel: React.ReactNode }) {
  const [tab, setTab] = useState<Tab>("restaurant");

  // Menu se #hotel / #restaurant pe aaye toh wahi tab kholo
  useEffect(() => {
    const sync = () => {
      if (window.location.hash === "#hotel") setTab("hotel");
      else if (window.location.hash === "#restaurant") setTab("restaurant");
    };
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);

  // Header ko batao — Hotel tab pe uska Log in / Register hotel wala ho jaata hai (LandingHeader)
  useEffect(() => {
    window.dispatchEvent(new CustomEvent(BUSINESS_TAB_EVENT, { detail: tab }));
  }, [tab]);

  const choose = (t: Tab) => {
    setTab(t);
    history.replaceState(null, "", `#${t}`);
  };

  const options: { key: Tab; label: string; sub: string; Icon: typeof UtensilsCrossed }[] = [
    { key: "restaurant", label: "Restaurant", sub: "Restaurants & cafés", Icon: UtensilsCrossed },
    { key: "hotel", label: "Hotel", sub: "Hotels & guest houses", Icon: BedDouble },
  ];

  return (
    <>
      <section id="restaurant" className="bg-[#E8F3FE] border-b border-[#D5E7FB] scroll-mt-24">
        <div id="hotel" className="mx-auto max-w-6xl px-4 sm:px-6 py-8 sm:py-10 flex flex-col items-center scroll-mt-24">
          <p className="text-sm font-medium text-[#1558B0] mb-4">Choose your business</p>
          <div role="tablist" aria-label="Business type" className="grid grid-cols-2 gap-3 sm:gap-4 w-full max-w-lg">
            {options.map(({ key, label, sub, Icon }) => {
              const active = tab === key;
              return (
                <button
                  key={key}
                  role="tab"
                  aria-selected={active}
                  onClick={() => choose(key)}
                  className={`flex flex-col sm:flex-row items-center justify-center gap-2 sm:gap-3 rounded-2xl px-4 py-4 sm:py-5 border-2 transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E6FD9] ${
                    active
                      ? "bg-[#1E6FD9] border-[#1E6FD9] text-white shadow-[0_14px_30px_-14px_rgba(30,111,217,0.9)]"
                      : "bg-white border-[#CFE3F9] text-[#0B2545] hover:border-[#1E6FD9]"
                  }`}
                >
                  <Icon size={28} strokeWidth={2} />
                  <span className="text-center sm:text-left">
                    <span className="block font-[family-name:var(--font-display)] font-bold text-xl sm:text-2xl leading-tight">{label}</span>
                    <span className={`block text-xs ${active ? "text-white/80" : "text-[#5B6B82]"}`}>{sub}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {tab === "restaurant" ? restaurant : hotel}
    </>
  );
}
