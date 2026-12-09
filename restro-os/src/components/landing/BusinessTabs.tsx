"use client";

import { useEffect, useState } from "react";
import { BedDouble, CircleDot, UtensilsCrossed, Dumbbell } from "lucide-react";

export type BusinessTab = "restaurant" | "hotel" | "billiard" | "gym";
export const TAB_KEYS: BusinessTab[] = ["restaurant", "hotel", "billiard", "gym"];
export const BUSINESS_TAB_EVENT = "aadant28:business-tab";

// Chuna hua business — URL hash (#hotel) se khulta hai, header ko batata hai (uska Log in / Register usi app ka).
// Shuru mein null — customer khud chune, warna hotel wala galti se restaurant mein login kar leta tha.
export function useBusinessTab() {
  const [tab, setTab] = useState<BusinessTab | null>(null);

  // Menu se #hotel / #billiard / #restaurant pe aaye toh wahi tab kholo
  useEffect(() => {
    const sync = () => {
      const h = window.location.hash.slice(1) as BusinessTab;
      if (TAB_KEYS.includes(h)) setTab(h);
    };
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);

  // Header ko batao — Hotel/Billiard tab pe uska Log in / Register usi app wala ho jaata hai (LandingHeader)
  useEffect(() => {
    window.dispatchEvent(new CustomEvent(BUSINESS_TAB_EVENT, { detail: tab }));
  }, [tab]);

  const choose = (t: BusinessTab) => {
    setTab(t);
    history.replaceState(null, "", `#${t}`);
  };
  return { tab, choose };
}

const OPTIONS: { key: BusinessTab; label: string; sub: string; Icon: typeof UtensilsCrossed }[] = [
  { key: "restaurant", label: "Restaurant", sub: "Restaurants & cafés", Icon: UtensilsCrossed },
  { key: "hotel", label: "Hotel", sub: "Hotels & guest houses", Icon: BedDouble },
  { key: "billiard", label: "Billiard", sub: "Snooker & pool clubs", Icon: CircleDot },
  { key: "gym", label: "Gym", sub: "Gyms & fitness centres", Icon: Dumbbell },
];

// Header ke neeche "Choose your business" — chaar bade option (har ek ka app alag: restro-os, hotel-os, billiard-os, gym-os)
export function BusinessBand({ tab, onChoose }: { tab: BusinessTab | null; onChoose: (t: BusinessTab) => void }) {
  return (
    <section id="restaurant" className="bg-[#E8F3FE] border-b border-[#D5E7FB] scroll-mt-24">
      <div id="hotel" className="scroll-mt-24">
        <div id="billiard" className="scroll-mt-24">
          <div id="gym" className="mx-auto max-w-6xl px-4 sm:px-6 py-8 sm:py-10 flex flex-col items-center scroll-mt-24">
            <p className="text-sm font-medium text-[#1558B0] mb-4">Choose your business</p>
            <div role="tablist" aria-label="Business type" className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-4 w-full max-w-4xl">
              {OPTIONS.map(({ key, label, sub, Icon }) => {
                const active = tab === key;
                return (
                  <button
                    key={key}
                    role="tab"
                    aria-selected={active}
                    onClick={() => onChoose(key)}
                    className={`flex flex-col sm:flex-row items-center justify-center gap-1.5 sm:gap-3 rounded-2xl px-2 sm:px-4 py-4 sm:py-5 border-2 transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E6FD9] ${
                      active
                        ? "bg-[#1E6FD9] border-[#1E6FD9] text-white shadow-[0_14px_30px_-14px_rgba(30,111,217,0.9)]"
                        : "bg-white border-[#CFE3F9] text-[#0B2545] hover:border-[#1E6FD9]"
                    }`}
                  >
                    <Icon size={26} strokeWidth={2} />
                    <span className="text-center sm:text-left min-w-0">
                      <span className="block font-[family-name:var(--font-display)] font-bold text-lg sm:text-2xl leading-tight">{label}</span>
                      <span className={`block text-[11px] sm:text-xs ${active ? "text-white" : "text-[#5B6B82]"}`}>{sub}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

// Purana tareeka — band + chune hue business ka apna Section
export function BusinessTabs({ restaurant, hotel, billiard, gym }: { restaurant: React.ReactNode; hotel: React.ReactNode; billiard: React.ReactNode; gym: React.ReactNode }) {
  const { tab, choose } = useBusinessTab();
  return (
    <>
      <BusinessBand tab={tab} onChoose={choose} />
      {tab === "hotel" ? hotel : tab === "gym" ? gym : tab === "billiard" ? billiard : restaurant}
    </>
  );
}
