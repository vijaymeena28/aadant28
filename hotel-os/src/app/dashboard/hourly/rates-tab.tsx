"use client";

import { useState } from "react";
import { toast } from "sonner";
import { api, btnPrimary, inr, input } from "@/lib/hotel/ui";
import { HOURLY_SLABS, hoursLabel } from "@/lib/hotel/hourly-calc";
import type { HourlyData } from "./types";

// Ghante ke rate — har room type ke 3 / 4 / 6 / 12 ghante (GST alag). Owner / manager hi badal sakte hain.
export function RatesTab({ data, onSaved }: { data: HourlyData; onSaved: () => void }) {
  const [enabled, setEnabled] = useState(data.enabled);
  const [grace, setGrace] = useState(String(data.graceMinutes));
  const [rates, setRates] = useState<Record<string, Record<string, string>>>(() =>
    Object.fromEntries(data.roomTypes.map((t) => [t.id, Object.fromEntries(HOURLY_SLABS.map((h) => [String(h), data.rates[t.id]?.[String(h)] != null ? String(data.rates[t.id][String(h)]) : ""]))]))
  );
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setSaving(true);
    const body = {
      enabled,
      graceMinutes: grace || "0",
      rates: Object.fromEntries(Object.entries(rates).map(([id, row]) => [id, Object.fromEntries(Object.entries(row).map(([h, v]) => [h, v.trim() === "" ? null : v.trim()]))])),
    };
    const r = await api("/hotel/api/hourly/settings", "PUT", body);
    setSaving(false);
    if (!r.ok) return toast.error(r.error);
    toast.success(enabled ? "Hourly rates saved. Hourly stays are on." : "Hourly rates saved. Hourly stays are off.");
    onSaved();
  };

  if (!data.roomTypes.length) {
    return <p className="bg-white rounded-xl border border-gray-200 p-6 text-sm text-gray-500">Add room types in Rooms & rates first.</p>;
  }

  return (
    <div className="bg-white rounded-xl border border-gray-200 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-2">
        <h2 className="font-semibold text-gray-900">Hourly rates</h2>
        <button
          type="button"
          role="switch"
          aria-checked={enabled}
          onClick={() => setEnabled(!enabled)}
          className="flex items-center gap-2 min-h-11 text-sm font-medium text-gray-800"
        >
          <span className={`relative w-11 h-6 rounded-full transition ${enabled ? "bg-[#1E6FD9]" : "bg-gray-300"}`}>
            <span className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-all ${enabled ? "left-[22px]" : "left-0.5"}`} />
          </span>
          {enabled ? "Hourly stays on" : "Hourly stays off"}
        </button>
      </div>
      <p className="text-sm text-gray-500 mb-4">Price for a room by the hour, without GST. Leave a box empty if you don&apos;t give that many hours.</p>

      <div className="overflow-x-auto">
        <table className="w-full text-sm min-w-[640px]">
          <thead>
            <tr className="text-left text-xs text-gray-500 border-b">
              <th className="py-2 pr-3 font-medium">Room type</th>
              <th className="py-2 pr-3 font-medium">Full day</th>
              {HOURLY_SLABS.map((h) => <th key={h} className="py-2 pr-3 font-medium">{hoursLabel(h)} (₹)</th>)}
            </tr>
          </thead>
          <tbody className="divide-y">
            {data.roomTypes.map((t) => {
              const count = data.rooms.filter((r) => r.roomTypeId === t.id).length;
              return (
                <tr key={t.id}>
                  <td className="py-2 pr-3">
                    <p className="font-semibold text-gray-900">{t.name}</p>
                    <p className="text-xs text-gray-500">{count} room{count === 1 ? "" : "s"}</p>
                  </td>
                  <td className="py-2 pr-3 text-gray-700">{inr(t.baseRate)}</td>
                  {HOURLY_SLABS.map((h) => (
                    <td key={h} className="py-2 pr-3">
                      <input
                        type="number"
                        min={0}
                        inputMode="decimal"
                        className={input}
                        value={rates[t.id]?.[String(h)] ?? ""}
                        onChange={(e) => setRates({ ...rates, [t.id]: { ...rates[t.id], [String(h)]: e.target.value } })}
                        aria-label={`${t.name}, ${hoursLabel(h)} rate`}
                        placeholder="—"
                      />
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <label className="mt-4 flex flex-wrap items-center gap-2 text-sm text-gray-700">
        Free extra minutes before the next rate
        <input type="number" min={0} max={60} className={input.replace("w-full", "w-24")} value={grace} onChange={(e) => setGrace(e.target.value)} aria-label="Free extra minutes" />
      </label>

      <ul className="mt-4 text-sm text-gray-600 list-disc pl-5 space-y-1">
        <li>Guest stays longer than booked: at check-out the rate for the hours actually stayed is used (3 → 4 → 6 → 12 hours).</li>
        <li>Longer than your biggest rate: the full day rate of the room type.</li>
        <li>Leaves early: the booked rate stays.</li>
        <li>GST is the same as for rooms (from your tax settings).</li>
        <li>A room given by the hour cannot be booked for the night at the same time, and the other way round.</li>
        <li>Hourly stays are kept apart from room bookings and bills, and do not change OTA room counts.</li>
      </ul>

      <button onClick={save} disabled={saving} className={`${btnPrimary} mt-5`}>{saving ? "Saving..." : "Save hourly rates"}</button>
    </div>
  );
}
