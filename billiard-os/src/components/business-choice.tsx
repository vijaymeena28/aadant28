"use client";

import { useEffect, useState } from "react";
import { BedDouble, CircleDot, Dumbbell, UtensilsCrossed } from "lucide-react";

// Login / Register page ke upar "Choose your business" — Restaurant / Hotel / Billiard / Gym.
// Chaaron alag app hain (aadant28.in/login, /hotel/login, /billiard/login, /gym/login), isliye button dabane pe
// us app ke page pe poora load (<a>, Link nahi — Link apna basePath jod deta).
// Yahi file chaaron apps mein same hai (restro-os, hotel-os, billiard-os, gym-os) — badlo toh chaaron mein.

export type Business = "restaurant" | "hotel" | "billiard" | "gym";

const OPTIONS: { key: Business; label: string; Icon: typeof BedDouble }[] = [
  { key: "restaurant", label: "Restaurant", Icon: UtensilsCrossed },
  { key: "hotel", label: "Hotel", Icon: BedDouble },
  { key: "billiard", label: "Billiard", Icon: CircleDot },
  { key: "gym", label: "Gym", Icon: Dumbbell },
];

// Pichhli baar kis business mein login kiya — bina chune login page khule toh wahi chuna hua mile
const KEY = "aadant28:business";

export function rememberBusiness(b: Business) {
  try {
    localStorage.setItem(KEY, b);
  } catch {
    // storage band (private mode) — koi baat nahi, agli baar khud chun lenge
  }
}

export function rememberedBusiness(): Business | null {
  try {
    const v = localStorage.getItem(KEY);
    return OPTIONS.some((o) => o.key === v) ? (v as Business) : null;
  } catch {
    return null;
  }
}

// Restaurant ka page /login hi hai (bina chune bhi yahi khulta hai), isliye chunav ?b=restaurant se pata chalta hai
export function businessUrl(b: Business, page: "login" | "register", code?: string | null) {
  const base = b === "restaurant" ? `/${page}?b=restaurant` : `/${b}/${page}`;
  if (!code) return base;
  return `${base}${base.includes("?") ? "&" : "?"}code=${encodeURIComponent(code)}`;
}

// onChoose diya ho (restaurant wala page — wahi bina chune bhi khulta hai) toh button page nahi badalte, bas chunav badalta hai:
// bhara hua email / password bana rehta hai aur form usi business ke API pe jaata hai.
export function BusinessChoice({ current, page, onChoose }: { current: Business | null; page: "login" | "register"; onChoose?: (b: Business) => void }) {
  // Register link mein trial code (?code=...) ho toh business badalne pe saath jaaye
  const [code, setCode] = useState<string | null>(null);
  useEffect(() => {
    if (page === "register") setCode(new URLSearchParams(window.location.search).get("code"));
  }, [page]);

  return (
    <div className="mb-5">
      <p className="text-sm font-medium text-gray-700 mb-2">Choose your business</p>
      <div className="grid grid-cols-4 gap-2">
        {OPTIONS.map(({ key, label, Icon }) => {
          const active = current === key;
          const cls = `flex flex-col items-center justify-center gap-1 rounded-xl border-2 px-1 py-2.5 text-xs font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E6FD9] ${
            active ? "bg-[#1E6FD9] border-[#1E6FD9] text-white" : "bg-white border-gray-200 text-gray-700 hover:border-[#1E6FD9]"
          }`;
          const inner = (
            <>
              <Icon className="w-5 h-5" aria-hidden="true" />
              {label}
            </>
          );
          return onChoose ? (
            <button key={key} type="button" onClick={() => onChoose(key)} aria-pressed={active} className={cls}>
              {inner}
            </button>
          ) : (
            <a key={key} href={businessUrl(key, page, code)} aria-current={active ? "true" : undefined} className={cls}>
              {inner}
            </a>
          );
        })}
      </div>
    </div>
  );
}

// Bina business chune Login / Create Account dabaya — "Select your business" popup. Chunte hi wahi kaam aage badhta hai.
export function BusinessPopup({ action, onChoose, onClose }: { action: string; onChoose: (b: Business) => void; onClose: () => void }) {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0B2545]/50" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby="business-popup-title" onClick={(e) => e.stopPropagation()} className="w-full max-w-sm bg-white rounded-2xl shadow-2xl p-6">
        <h2 id="business-popup-title" className="text-xl font-bold text-gray-900">Select your business</h2>
        <p className="text-sm text-gray-500 mt-1 mb-4">Choose your business to {action}.</p>
        <div className="grid grid-cols-2 gap-3">
          {OPTIONS.map(({ key, label, Icon }, i) => (
            <button
              key={key}
              type="button"
              autoFocus={i === 0}
              onClick={() => onChoose(key)}
              className="flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-gray-200 bg-white px-2 py-5 text-sm font-semibold text-gray-800 hover:border-[#1E6FD9] hover:bg-[#E8F3FE] transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E6FD9]"
            >
              <Icon className="w-7 h-7 text-[#1E6FD9]" aria-hidden="true" />
              {label}
            </button>
          ))}
        </div>
        <button type="button" onClick={onClose} className="mt-4 w-full py-2.5 text-sm font-medium text-gray-600 hover:text-gray-900">
          Cancel
        </button>
      </div>
    </div>
  );
}

// Us business ka API / page — restaurant ka koi prefix nahi, baaki /hotel, /billiard, /gym
export function businessPath(b: Business, path: string) {
  return b === "restaurant" ? path : `/${b}${path}`;
}
