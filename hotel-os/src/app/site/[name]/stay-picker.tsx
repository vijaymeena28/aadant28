"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarDays } from "lucide-react";

// Site ke upar tareekh chunna → booking form usi tareekh ke saath khulta hai (/hotel/b/<token>?checkIn=…&checkOut=…)
const pad = (n: number) => String(n).padStart(2, "0");
const key = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const plus = (k: string, days: number) => {
  const d = new Date(`${k}T12:00:00`);
  d.setDate(d.getDate() + days);
  return key(d);
};

const field = "mt-1 w-full rounded-xl border border-white/25 bg-white/95 px-3 py-2.5 text-base text-slate-900 focus:outline-none focus:ring-2 focus:ring-[var(--s-glow)]";
const label = "block text-[11px] font-semibold uppercase tracking-[0.16em] text-white/75";

export function StayPicker({ token, instant }: { token: string; instant: boolean }) {
  const router = useRouter();
  const [today, setToday] = useState("");
  const [checkIn, setCheckIn] = useState("");
  const [checkOut, setCheckOut] = useState("");

  // Aaj ki tareekh browser se (server aur phone ka din alag ho sakta hai)
  useEffect(() => {
    const t = key(new Date());
    setToday(t);
    setCheckIn(t);
    setCheckOut(plus(t, 1));
  }, []);

  const go = (e: React.FormEvent) => {
    e.preventDefault();
    if (!checkIn || !checkOut) return;
    router.push(`/b/${token}?checkIn=${checkIn}&checkOut=${checkOut}`);
  };

  return (
    <form onSubmit={go} className="grid gap-3 rounded-2xl border border-white/15 bg-black/35 p-4 backdrop-blur-md sm:grid-cols-[1fr_1fr_auto] sm:items-end">
      <div>
        <label htmlFor="sp-in" className={label}>Check-in</label>
        <input
          id="sp-in"
          type="date"
          required
          className={field}
          value={checkIn}
          min={today || undefined}
          onChange={(e) => {
            const v = e.target.value;
            setCheckIn(v);
            if (v && checkOut <= v) setCheckOut(plus(v, 1));
          }}
        />
      </div>
      <div>
        <label htmlFor="sp-out" className={label}>Check-out</label>
        <input id="sp-out" type="date" required className={field} value={checkOut} min={checkIn ? plus(checkIn, 1) : undefined} onChange={(e) => setCheckOut(e.target.value)} />
      </div>
      <button
        type="submit"
        className="inline-flex items-center justify-center gap-2 rounded-full bg-[var(--s-accent)] px-6 py-3 text-sm font-semibold text-white shadow-[0_12px_30px_-12px_var(--s-accent)] transition hover:bg-[var(--s-accent2)] focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
      >
        <CalendarDays className="h-4 w-4" aria-hidden="true" /> {instant ? "Check rooms and book" : "Check rooms"}
      </button>
    </form>
  );
}
