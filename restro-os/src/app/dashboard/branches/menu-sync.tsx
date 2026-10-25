"use client";

import { useState } from "react";
import { toast } from "sonner";
import { RefreshCw } from "lucide-react";
import { confirmDialog } from "@/components/dialogs";

// "Send menu to other branches" — ek branch ka menu baaki mein (naam se milake). Pehle preview, phir apply.

interface BranchView {
  outletId: string;
  name: string;
  newCategories: string[];
  newDishes: string[];
  priceChanges: { name: string; before: number; after: number }[];
  detailChanges: string[];
  onlyHere: number;
}

const rs = (n: number) => `₹${n.toFixed(n % 1 === 0 ? 0 : 2)}`;
const list = (names: string[], max = 6) => names.slice(0, max).join(", ") + (names.length > max ? ` and ${names.length - max} more` : "");

export function MenuSyncCard({ branches, current }: { branches: { id: string; name: string }[]; current: string }) {
  const [from, setFrom] = useState(current);
  const [to, setTo] = useState<string[]>(branches.filter((b) => b.id !== current).map((b) => b.id));
  const [prices, setPrices] = useState(true);
  const [details, setDetails] = useState(false);
  const [preview, setPreview] = useState<BranchView[] | null>(null);
  const [busy, setBusy] = useState(false);

  const targets = branches.filter((b) => b.id !== from);
  const chosen = to.filter((id) => id !== from);
  // Kuch bhi badla toh purana preview bekaar
  const reset = () => setPreview(null);

  const call = async (apply: boolean) => {
    setBusy(true);
    try {
      const res = await fetch("/api/outlets/sync-menu", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fromOutletId: from, toOutletIds: chosen, prices, details, apply }),
      });
      const j = await res.json();
      if (!j.success) throw new Error(j.error || "Could not check the menu");
      return j.data.branches as BranchView[];
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Network problem — please try again");
      return null;
    } finally {
      setBusy(false);
    }
  };

  const total = (p: BranchView[]) => p.reduce((a, b) => a + b.newCategories.length + b.newDishes.length + b.priceChanges.length + b.detailChanges.length, 0);

  const apply = async () => {
    if (!preview) return;
    const fromName = branches.find((b) => b.id === from)?.name;
    if (!(await confirmDialog(`Send the ${fromName} menu to ${preview.map((p) => p.name).join(", ")}? Price changes can be undone from the Menu page (Undo).`, { confirmLabel: "Send menu" }))) return;
    const done = await call(true);
    if (!done) return;
    toast.success(`Menu sent — ${total(done)} change${total(done) === 1 ? "" : "s"} across ${done.length} branch${done.length === 1 ? "" : "es"}`);
    setPreview(null);
  };

  return (
    <div className="bg-white rounded-xl border p-4 sm:p-5 mt-6">
      <h2 className="font-bold text-gray-900 flex items-center gap-2">
        <RefreshCw className="w-5 h-5 text-[#1E6FD9]" aria-hidden="true" /> Send menu to other branches
      </h2>
      <p className="text-sm text-gray-500 mt-1 mb-4">
        Changed the menu in one branch? Copy new dishes and prices to the others. Dishes are matched by name. Nothing is deleted, and each branch keeps its own available / out-of-stock setting.
      </p>

      <label className="block mb-3">
        <span className="block text-sm font-medium text-gray-700 mb-1">From</span>
        <select value={from} onChange={(e) => { setFrom(e.target.value); setTo(branches.filter((b) => b.id !== e.target.value).map((b) => b.id)); reset(); }}
          className="w-full h-11 px-3 border border-gray-300 rounded-lg text-sm bg-white">
          {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
        </select>
      </label>

      <p className="text-sm font-medium text-gray-700 mb-1">To</p>
      <div className="flex flex-wrap gap-2 mb-4">
        {targets.map((b) => {
          const on = to.includes(b.id);
          return (
            <label key={b.id} className={`h-10 px-3 rounded-lg border flex items-center gap-2 text-sm cursor-pointer ${on ? "border-[#1E6FD9] bg-[#EAF3FE]" : ""}`}>
              <input type="checkbox" checked={on} onChange={() => { setTo(on ? to.filter((x) => x !== b.id) : [...to, b.id]); reset(); }} className="accent-[#1E6FD9] w-4 h-4" />
              {b.name}
            </label>
          );
        })}
      </div>

      <p className="text-sm font-medium text-gray-700 mb-2">What to send</p>
      <div className="space-y-2 mb-4 text-sm">
        <label className="flex items-start gap-3 opacity-80">
          <input type="checkbox" checked disabled className="accent-[#1E6FD9] w-4 h-4 mt-0.5" />
          <span>New dishes and categories <span className="text-gray-500">(always)</span></span>
        </label>
        <label className="flex items-start gap-3 cursor-pointer">
          <input type="checkbox" checked={prices} onChange={(e) => { setPrices(e.target.checked); reset(); }} className="accent-[#1E6FD9] w-4 h-4 mt-0.5" />
          <span>Prices <span className="text-gray-500">— dish, size and add-on prices</span></span>
        </label>
        <label className="flex items-start gap-3 cursor-pointer">
          <input type="checkbox" checked={details} onChange={(e) => { setDetails(e.target.checked); reset(); }} className="accent-[#1E6FD9] w-4 h-4 mt-0.5" />
          <span>Other details <span className="text-gray-500">— photo, description, Hindi name, veg / non-veg, spice, category, combos, new sizes &amp; add-ons</span></span>
        </label>
      </div>

      {!preview ? (
        <button onClick={async () => { const p = await call(false); if (p) setPreview(p); }} disabled={busy || !chosen.length}
          className="h-11 px-5 rounded-xl bg-[#1E6FD9] hover:bg-[#1558B0] disabled:opacity-50 text-white font-semibold">
          {busy ? "Checking…" : "Preview changes"}
        </button>
      ) : (
        <div>
          <div className="space-y-3 mb-4">
            {preview.map((p) => {
              const n = p.newCategories.length + p.newDishes.length + p.priceChanges.length + p.detailChanges.length;
              return (
                <div key={p.outletId} className="rounded-xl border bg-gray-50 p-3 text-sm">
                  <p className="font-semibold text-gray-900 mb-1">{p.name}</p>
                  {n === 0 ? (
                    <p className="text-gray-500">Already the same — nothing to change.</p>
                  ) : (
                    <ul className="space-y-1 text-gray-700">
                      {p.newCategories.length > 0 && <li><b>{p.newCategories.length} new categor{p.newCategories.length === 1 ? "y" : "ies"}:</b> {list(p.newCategories)}</li>}
                      {p.newDishes.length > 0 && <li><b>{p.newDishes.length} new dish{p.newDishes.length === 1 ? "" : "es"}:</b> {list(p.newDishes)}</li>}
                      {p.priceChanges.length > 0 && (
                        <li>
                          <b>{p.priceChanges.length} price change{p.priceChanges.length === 1 ? "" : "s"}:</b>{" "}
                          {p.priceChanges.slice(0, 5).map((c) => `${c.name} ${rs(c.before)} → ${rs(c.after)}`).join(", ")}
                          {p.priceChanges.length > 5 && ` and ${p.priceChanges.length - 5} more`}
                        </li>
                      )}
                      {p.detailChanges.length > 0 && <li><b>{p.detailChanges.length} dish{p.detailChanges.length === 1 ? "" : "es"} updated:</b> {list(p.detailChanges)}</li>}
                    </ul>
                  )}
                  {p.onlyHere > 0 && <p className="text-xs text-gray-500 mt-1">{p.onlyHere} dish{p.onlyHere === 1 ? " is" : "es are"} only in {p.name} — left as they are.</p>}
                </div>
              );
            })}
          </div>
          <div className="flex flex-wrap gap-2">
            <button onClick={apply} disabled={busy || total(preview) === 0}
              className="h-11 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-semibold">
              {busy ? "Sending…" : "Send menu"}
            </button>
            <button onClick={reset} disabled={busy} className="h-11 px-4 rounded-xl border font-semibold text-sm">Back</button>
          </div>
        </div>
      )}
    </div>
  );
}
