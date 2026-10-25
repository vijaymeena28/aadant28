"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Sparkles, Trash2 } from "lucide-react";
import { confirmDialog } from "@/components/dialogs";
import { api, btnPrimary, input } from "@/lib/hotel/ui";

// Smart pricing — hotel bhare toh rate apne aap upar, khaali rahe toh (chaho toh) neeche. Normal / weekend rate pe lagta hai.

interface Rule {
  id: string;
  roomTypeId: string | null;
  condition: "ABOVE" | "BELOW";
  occupancy: number;
  percent: number;
  isActive: boolean;
}

const PRESETS = [
  { label: "Busy: 80%+ full → +15%", condition: "ABOVE" as const, occupancy: 80, percent: 15 },
  { label: "Quiet: under 30% → −10%", condition: "BELOW" as const, occupancy: 30, percent: -10 },
];

export function SmartPricing({ types, onChanged }: { types: { id: string; name: string }[]; onChanged: () => void }) {
  const [rules, setRules] = useState<Rule[] | null>(null);
  const [form, setForm] = useState({ roomTypeId: "", condition: "ABOVE" as Rule["condition"], occupancy: "80", percent: "15" });
  const [busy, setBusy] = useState(false);

  const load = async () => {
    const r = await api<Rule[]>("/hotel/api/pricing-rules");
    if (r.ok) setRules(r.data);
    else toast.error(r.error);
  };
  useEffect(() => {
    load();
  }, []);

  const typeName = (id: string | null) => (id ? types.find((t) => t.id === id)?.name ?? "Deleted room type" : "All room types");
  const text = (r: Pick<Rule, "condition" | "occupancy" | "percent">) =>
    `${r.condition === "ABOVE" ? `${r.occupancy}% or more full` : `under ${r.occupancy}% full`} → ${r.percent > 0 ? "+" : "−"}${Math.abs(r.percent)}%`;

  const add = async (body: { roomTypeId: string | null; condition: Rule["condition"]; occupancy: number; percent: number }) => {
    setBusy(true);
    const r = await api<Rule>("/hotel/api/pricing-rules", "POST", body);
    setBusy(false);
    if (!r.ok) return toast.error(r.error);
    toast.success("Rule added — new bookings use it from now");
    await load();
    onChanged();
  };

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    const pct = Math.abs(parseInt(form.percent, 10) || 0);
    add({
      roomTypeId: form.roomTypeId || null,
      condition: form.condition,
      occupancy: parseInt(form.occupancy, 10) || 0,
      // Bhara → +, khaali → − (user sirf number likhe)
      percent: form.condition === "ABOVE" ? pct : -pct,
    });
  };

  const toggle = async (rule: Rule) => {
    const r = await api("/hotel/api/pricing-rules", "PATCH", { id: rule.id, isActive: !rule.isActive });
    if (!r.ok) return toast.error(r.error);
    await load();
    onChanged();
  };

  const remove = async (rule: Rule) => {
    if (!(await confirmDialog(`Delete the rule "${typeName(rule.roomTypeId)}: ${text(rule)}"? Bookings already made keep their rates.`, { confirmLabel: "Delete" }))) return;
    const r = await api(`/hotel/api/pricing-rules?id=${rule.id}`, "DELETE");
    if (!r.ok) return toast.error(r.error);
    await load();
    onChanged();
  };

  return (
    <div className="bg-white rounded-xl border border-gray-200 p-5 mb-6">
      <h2 className="font-semibold text-gray-900 flex items-center gap-2">
        <Sparkles className="w-5 h-5 text-rose-500" aria-hidden="true" /> Smart pricing (occupancy)
      </h2>
      <p className="text-sm text-gray-500 mt-1 mb-4">
        Rates change by themselves with how full the room type is that night (bookings + OTA blocks). Works on the normal and weekend rate, rounded to ₹10. Your special rates above always win, and a booking keeps the rate it was made at.
      </p>

      {rules && rules.length > 0 && (
        <div className="divide-y border rounded-lg mb-4">
          {rules.map((r) => (
            <div key={r.id} className={`flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-sm ${r.isActive ? "" : "opacity-50"}`}>
              <span>
                <b>{typeName(r.roomTypeId)}:</b>{" "}
                <span className={r.percent > 0 ? "text-rose-700" : "text-emerald-700"}>{text(r)}</span>
              </span>
              <span className="flex items-center gap-2">
                <label className="flex items-center gap-1.5 text-xs text-gray-600 cursor-pointer">
                  <input type="checkbox" checked={r.isActive} onChange={() => toggle(r)} className="w-4 h-4 accent-[#1E6FD9]" />
                  {r.isActive ? "On" : "Off"}
                </label>
                <button onClick={() => remove(r)} aria-label="Delete rule" className="w-9 h-9 rounded-lg border flex items-center justify-center text-gray-500 hover:text-red-600">
                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                </button>
              </span>
            </div>
          ))}
        </div>
      )}

      {rules && rules.length === 0 && (
        <div className="flex flex-wrap gap-2 mb-4">
          {PRESETS.map((p) => (
            <button key={p.label} type="button" disabled={busy} onClick={() => add({ roomTypeId: null, condition: p.condition, occupancy: p.occupancy, percent: p.percent })}
              className="h-9 px-3 rounded-full border text-sm font-medium hover:bg-gray-50">
              + {p.label}
            </button>
          ))}
        </div>
      )}

      <form onSubmit={save} className="grid sm:grid-cols-[1.3fr_1.3fr_0.8fr_0.8fr_auto] gap-3 items-end">
        <label className="text-sm font-medium text-gray-700">Room type
          <select className={`${input} mt-1`} value={form.roomTypeId} onChange={(e) => setForm({ ...form, roomTypeId: e.target.value })}>
            <option value="">All room types</option>
            {types.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </label>
        <label className="text-sm font-medium text-gray-700">When
          <select className={`${input} mt-1`} value={form.condition}
            onChange={(e) => {
              const c = e.target.value as Rule["condition"];
              setForm({ ...form, condition: c, occupancy: c === "ABOVE" ? "80" : "30", percent: c === "ABOVE" ? "15" : "10" });
            }}>
            <option value="ABOVE">Busy — this full or more</option>
            <option value="BELOW">Quiet — less full than</option>
          </select>
        </label>
        <label className="text-sm font-medium text-gray-700">Full (%)
          <input type="number" min={1} max={100} className={`${input} mt-1`} value={form.occupancy} onChange={(e) => setForm({ ...form, occupancy: e.target.value })} required />
        </label>
        <label className="text-sm font-medium text-gray-700">{form.condition === "ABOVE" ? "Raise by (%)" : "Lower by (%)"}
          <input type="number" min={1} max={form.condition === "ABOVE" ? 100 : 90} className={`${input} mt-1`} value={form.percent} onChange={(e) => setForm({ ...form, percent: e.target.value })} required />
        </label>
        <button disabled={busy} className={btnPrimary}>{busy ? "Saving…" : "Add rule"}</button>
      </form>
      <p className="text-xs text-gray-500 mt-2">If several rules match, the strongest one is used. Turn a rule off any time — bookings already made keep their rates.</p>
    </div>
  );
}
