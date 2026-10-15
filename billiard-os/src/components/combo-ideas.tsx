"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Layers, X } from "lucide-react";
import type { ComboIdea } from "@/lib/combos";

const inr = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;

// Insights — "Combo ideas": kaunsi dishes tables saath lete hain; ek tap mein combo menu mein
export function ComboIdeas() {
  const [ideas, setIdeas] = useState<ComboIdea[] | null>(null);
  const [editing, setEditing] = useState<{ idea: ComboIdea; name: string; price: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const load = () =>
    fetch("/billiard/api/combos")
      .then((r) => r.json())
      .then((j) => setIdeas(j.success ? j.data : []))
      .catch(() => setIdeas([]));

  useEffect(() => {
    load();
  }, []);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setError("");
    setSaving(true);
    try {
      const j = await (
        await fetch("/billiard/api/combos", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: editing.name, price: editing.price, parts: editing.idea.parts.map((p) => ({ menuItemId: p.menuItemId, qty: p.qty })) }),
        })
      ).json();
      if (!j.success) setError(j.error || "Could not create the combo");
      else {
        toast.success("Combo added to your menu under “Combos”");
        setEditing(null);
        load();
      }
    } catch {
      setError("Network problem — please try again");
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="bg-white rounded-xl border border-gray-200 p-5 mb-6">
      <h3 className="font-semibold text-gray-900 flex items-center gap-2">
        <Layers className="w-4 h-4 text-orange-500" aria-hidden="true" /> Combo ideas
      </h3>
      <p className="text-xs text-gray-500 mb-4">Dishes your tables often order together (last 60 days). A combo at a small discount raises the average bill.</p>

      {ideas === null ? (
        <p className="text-sm text-gray-500">Looking at your orders…</p>
      ) : ideas.length === 0 ? (
        <p className="text-sm text-gray-500">No strong pairs yet. Ideas appear once a few tables order the same dishes together.</p>
      ) : (
        <div className="grid gap-3">
          {ideas.map((i) => (
            <div key={i.key} className="rounded-xl border border-orange-200 bg-orange-50/50 p-4 flex flex-wrap items-center gap-3">
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-gray-900">{i.parts.map((p) => `${p.qty > 1 ? `${p.qty}× ` : ""}${p.name}`).join(" + ")}</p>
                <p className="text-sm text-gray-600 mt-0.5">
                  {i.sharePct}% of tables order these together ({i.sessions}) · separately {inr(i.fullPrice)} → combo <b className="text-gray-900">{inr(i.suggestedPrice)}</b>
                </p>
              </div>
              <button
                onClick={() => { setError(""); setEditing({ idea: i, name: i.name, price: String(i.suggestedPrice) }); }}
                className="h-10 px-4 rounded-lg bg-orange-500 hover:bg-orange-600 text-white text-sm font-semibold shrink-0"
              >
                Create combo
              </button>
            </div>
          ))}
        </div>
      )}

      {editing && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center" onClick={() => setEditing(null)}>
          <form onSubmit={create} onClick={(e) => e.stopPropagation()} className="bg-white w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl p-5 sm:p-6 grid gap-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold">Create combo</h2>
              <button type="button" onClick={() => setEditing(null)} aria-label="Close" className="w-11 h-11 rounded-xl flex items-center justify-center text-gray-500 hover:bg-gray-100">
                <X className="w-6 h-6" />
              </button>
            </div>
            <ul className="text-sm text-gray-700 bg-gray-50 rounded-lg p-3 space-y-1">
              {editing.idea.parts.map((p) => (
                <li key={p.menuItemId} className="flex justify-between">
                  <span>{p.qty}× {p.name}</span>
                  <span className="text-gray-500">{inr(p.price * p.qty)}</span>
                </li>
              ))}
              <li className="flex justify-between border-t pt-1 font-semibold">
                <span>Separately</span>
                <span>{inr(editing.idea.fullPrice)}</span>
              </li>
            </ul>
            <label className="grid gap-1 text-sm font-medium">
              Combo name
              <input value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} maxLength={80} className="h-11 px-3 border rounded-lg text-sm" />
            </label>
            <label className="grid gap-1 text-sm font-medium">
              Combo price (₹)
              <input type="number" inputMode="decimal" min={1} value={editing.price} onChange={(e) => setEditing({ ...editing, price: e.target.value })} className="h-11 px-3 border rounded-lg text-sm" />
              {Number(editing.price) > 0 && Number(editing.price) < editing.idea.fullPrice && (
                <span className="text-xs text-emerald-700">Guests save {inr(editing.idea.fullPrice - Number(editing.price))}</span>
              )}
            </label>
            {error && <p className="text-sm text-red-600" role="alert">{error}</p>}
            <button type="submit" disabled={saving} className="h-12 rounded-xl bg-[#1E6FD9] hover:bg-[#1558B0] disabled:opacity-60 text-white font-semibold">
              {saving ? "Creating…" : "Add to menu"}
            </button>
            <p className="text-xs text-gray-500 -mt-2">It appears under “Combos” on your QR menu. You can edit or hide it from the Menu page.</p>
          </form>
        </div>
      )}
    </section>
  );
}
