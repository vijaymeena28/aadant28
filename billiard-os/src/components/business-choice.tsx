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

export function BusinessChoice({ current, page }: { current: Business | null; page: "login" | "register" }) {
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
          return (
            <a
              key={key}
              href={businessUrl(key, page, code)}
              aria-current={active ? "true" : undefined}
              className={`flex flex-col items-center justify-center gap-1 rounded-xl border-2 px-1 py-2.5 text-xs font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E6FD9] ${
                active ? "bg-[#1E6FD9] border-[#1E6FD9] text-white" : "bg-white border-gray-200 text-gray-700 hover:border-[#1E6FD9]"
              }`}
            >
              <Icon className="w-5 h-5" aria-hidden="true" />
              {label}
            </a>
          );
        })}
      </div>
      {!current && (
        <p role="status" className="mt-3 p-3 bg-[#E8F3FE] border border-[#CFE3F9] text-[#0F2E57] text-sm rounded-lg">
          Please choose your business above to continue.
        </p>
      )}
    </div>
  );
}
