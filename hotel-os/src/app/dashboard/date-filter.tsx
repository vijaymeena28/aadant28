"use client";

import { useState } from "react";
import { CalendarRange } from "lucide-react";

// List ka date filter — Sab / Aaj / Kal / Is hafte / Is mahine / apni dates. Value: { from, to } ("YYYY-MM-DD", IST) ya null
export type DateRange = { from: string; to: string } | null;

const IST = 5.5 * 3600_000;
const key = (d: Date) => new Date(d.getTime() + IST).toISOString().slice(0, 10);
const shift = (k: string, days: number) => {
  const d = new Date(`${k}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

function presets() {
  const today = key(new Date());
  const dow = (new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7; // Somvar = 0
  return [
    { id: "all", label: "All dates", range: null as DateRange },
    { id: "today", label: "Today", range: { from: today, to: today } },
    { id: "yesterday", label: "Yesterday", range: { from: shift(today, -1), to: shift(today, -1) } },
    { id: "week", label: "This week", range: { from: shift(today, -dow), to: today } },
    { id: "month", label: "This month", range: { from: `${today.slice(0, 8)}01`, to: today } },
  ];
}

export function rangeQuery(r: DateRange) {
  return r ? `&from=${r.from}&to=${r.to}` : "";
}

export function DateFilter({ value, onChange }: { value: DateRange; onChange: (r: DateRange) => void }) {
  const list = presets();
  const match = list.find((p) => JSON.stringify(p.range) === JSON.stringify(value));
  const [custom, setCustom] = useState(!match && !!value);
  const [from, setFrom] = useState(value?.from ?? key(new Date()));
  const [to, setTo] = useState(value?.to ?? key(new Date()));

  return (
    <div className="flex flex-wrap items-center gap-2">
      <CalendarRange className="w-4 h-4 text-gray-400" aria-hidden="true" />
      <select
        value={custom ? "custom" : match?.id ?? "all"}
        onChange={(e) => {
          if (e.target.value === "custom") {
            setCustom(true);
            onChange({ from, to });
            return;
          }
          setCustom(false);
          onChange(list.find((p) => p.id === e.target.value)?.range ?? null);
        }}
        aria-label="Date"
        className="h-10 px-3 border border-gray-300 rounded-lg text-sm bg-white"
      >
        {list.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
        <option value="custom">Choose dates…</option>
      </select>
      {custom && (
        <>
          <input type="date" value={from} max={to} onChange={(e) => { setFrom(e.target.value); onChange({ from: e.target.value, to }); }} aria-label="From" className="h-10 px-2 border border-gray-300 rounded-lg text-sm" />
          <span className="text-gray-400 text-sm">to</span>
          <input type="date" value={to} min={from} onChange={(e) => { setTo(e.target.value); onChange({ from, to: e.target.value }); }} aria-label="To" className="h-10 px-2 border border-gray-300 rounded-lg text-sm" />
        </>
      )}
    </div>
  );
}

// "Today" / "Yesterday" / "8 Oct" — list ke group ki heading
export function dayHeading(k: string) {
  const today = key(new Date());
  if (k === today) return "Today";
  if (k === shift(today, -1)) return "Yesterday";
  if (k === shift(today, 1)) return "Tomorrow";
  return new Date(`${k}T00:00:00Z`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
}

// ISO timestamp → IST din ("YYYY-MM-DD")
export const istKey = (iso: string) => key(new Date(iso));

// Rows ko din ke hisaab se group karo (order wahi rehta hai)
export function groupByDay<T>(rows: T[], dayOf: (r: T) => string) {
  const out: { day: string; rows: T[] }[] = [];
  for (const r of rows) {
    const d = dayOf(r);
    const last = out[out.length - 1];
    if (last && last.day === d) last.rows.push(r);
    else out.push({ day: d, rows: [r] });
  }
  return out;
}
