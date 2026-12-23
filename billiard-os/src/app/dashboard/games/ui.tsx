"use client";

import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { money, type GamePricing, type GameView } from "@/lib/game-calc";

export interface BoardTable extends GamePricing {
  id: string;
  label: string;
  kind: string;
  kindLabel: string;
  minCharge: number;
  mode: string;
  frameRate: number | null;
  // Aaj is table pe pichhle game ke players — "Next frame" mein pehle se bhare
  lastNames: string[] | null;
  foodTotal: number;
  game: GameView | null;
}

// Club ki currency (₹ / Rs) — Game tables page load pe setCurrency hota hai
export const inr = (n: number) => money(n);

export async function gameApi(body: object) {
  try {
    const res = await fetch("/billiard/api/games", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    // Ghanti (OrderAlerts) turant dobara dekhe — accept / start hote hi band ho
    if (data?.success) window.dispatchEvent(new Event("restroos:orders-changed"));
    return data;
  } catch {
    return { success: false, error: "Something went wrong" };
  }
}

// Har second chalne wali ghadi — server ke time ke hisaab se (phone ka time galat ho toh bhi sahi)
export function useServerClock(serverTime: string | undefined) {
  const [offset, setOffset] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (serverTime) setOffset(new Date(serverTime).getTime() - Date.now());
  }, [serverTime]);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  return now + offset;
}

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-end sm:items-center justify-center p-0 sm:p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="bg-white w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl max-h-[92vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 bg-white flex items-center justify-between px-5 py-4 border-b">
          <h2 className="font-bold text-gray-900">{title}</h2>
          <button onClick={onClose} aria-label="Close" className="w-8 h-8 rounded-lg hover:bg-gray-100 flex items-center justify-center">
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}

// Players ki ginti + optional naam
export function PlayerNames({ names, setNames, max }: { names: string[]; setNames: (n: string[]) => void; max: number }) {
  const setCount = (n: number) => {
    const count = Math.min(max, Math.max(1, n));
    setNames(Array.from({ length: count }, (_, i) => names[i] ?? ""));
  };
  return (
    <div>
      <p className="text-sm font-medium text-gray-700 mb-2">How many players?</p>
      <div className="flex items-center gap-3 mb-4">
        <button type="button" onClick={() => setCount(names.length - 1)} aria-label="Fewer players" className="w-11 h-11 rounded-xl border text-xl font-bold hover:bg-gray-50">−</button>
        <span className="text-2xl font-bold w-10 text-center" aria-live="polite">{names.length}</span>
        <button type="button" onClick={() => setCount(names.length + 1)} aria-label="More players" className="w-11 h-11 rounded-xl border text-xl font-bold hover:bg-gray-50">+</button>
      </div>
      <p className="text-sm font-medium text-gray-700 mb-2">Names <span className="text-gray-400 font-normal">(optional)</span></p>
      <div className="space-y-2">
        {names.map((n, i) => (
          <input
            key={i}
            value={n}
            maxLength={40}
            onChange={(e) => setNames(names.map((x, j) => (j === i ? e.target.value : x)))}
            placeholder={`Player ${i + 1}`}
            aria-label={`Player ${i + 1} name`}
            className="w-full h-10 px-3 border border-gray-300 rounded-lg text-sm"
          />
        ))}
      </div>
    </div>
  );
}
