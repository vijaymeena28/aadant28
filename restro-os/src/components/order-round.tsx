"use client";

import { useState } from "react";
import { ChevronDown, Repeat } from "lucide-react";

// "Extra order · Round 2" — same table ka aage ka order, naya customer nahi
export function RoundBadge({ round, table }: { round: number; table: string }) {
  if (round < 2) return null;
  return (
    <p className="inline-flex items-center gap-1.5 text-xs font-bold text-orange-800 bg-orange-100 border border-orange-200 rounded-full px-2.5 py-1 mb-2">
      <Repeat className="w-3.5 h-3.5" aria-hidden="true" /> Extra order · Round {round} · Table {table}
    </p>
  );
}

// Is table pe pehle kya mangaya tha — ek line, tap karke poori list
export function EarlierItems({ items }: { items: { name: string; quantity: number }[] }) {
  const [open, setOpen] = useState(false);
  if (!items.length) return null;
  const line = items.map((i) => `${i.quantity}× ${i.name}`).join(", ");
  return (
    <div className="mb-3 rounded-lg border border-dashed border-orange-300 bg-orange-50/60 text-xs text-gray-700">
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="w-full flex items-center gap-1.5 px-3 py-2 text-left">
        <span className="font-semibold text-orange-800 shrink-0">Already at this table:</span>
        <span className={open ? "hidden" : "truncate"}>{line}</span>
        <ChevronDown className={`w-4 h-4 ml-auto shrink-0 text-orange-700 transition ${open ? "rotate-180" : ""}`} aria-hidden="true" />
      </button>
      {open && (
        <ul className="px-3 pb-2 space-y-0.5">
          {items.map((i) => (
            <li key={i.name}>
              <span className="font-semibold">{i.quantity}×</span> {i.name}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
