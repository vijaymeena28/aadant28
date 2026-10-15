"use client";

import { useCallback, useEffect, useState } from "react";
import { api, input, qtyText, rupees, type StockItem } from "./shared";
import { X } from "lucide-react";

interface RecipeRow {
  menuItemId: string;
  name: string;
  category: string;
  price: number;
  lines: { stockItemId: string; name: string; unit: string; qty: number }[];
  plateCost: number;
  foodCostPct: number | null;
}

// Har dish mein kitna maal lagta hai — isi se auto kharch aur plate ki laagat
export function RecipesTab({ items, canManage }: { items: StockItem[]; canManage: boolean }) {
  const [rows, setRows] = useState<RecipeRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState<{ stockItemId: string; qty: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState("");

  const load = useCallback(async () => {
    const d = await api("/billiard/api/inventory/recipes");
    if (d.success) setRows(d.data);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const startEdit = (r: RecipeRow) => {
    setEditing(r.menuItemId);
    setDraft(r.lines.length ? r.lines.map((l) => ({ stockItemId: l.stockItemId, qty: String(l.qty) })) : [{ stockItemId: "", qty: "" }]);
  };

  const save = async (menuItemId: string) => {
    const lines = draft.filter((d) => d.stockItemId && parseFloat(d.qty) > 0).map((d) => ({ stockItemId: d.stockItemId, qty: parseFloat(d.qty) }));
    setBusy(true);
    const d = await api("/billiard/api/inventory/recipes", "PUT", { menuItemId, lines });
    setBusy(false);
    if (d.success) {
      setEditing(null);
      load();
    }
  };

  if (loading) return <p className="text-gray-500 py-10 text-center">Loading recipes...</p>;
  if (rows.length === 0) return <div className="bg-white rounded-xl border p-10 text-center text-gray-500">Add dishes in Menu first.</div>;

  const shown = rows.filter((r) => !search.trim() || r.name.toLowerCase().includes(search.trim().toLowerCase()));
  const unitOf = (id: string) => items.find((i) => i.id === id)?.unit || "";

  return (
    <div>
      <p className="text-sm text-gray-500 mb-3">
        Set how much stock each dish uses (per plate). With automatic stock deduction ON, this stock is reduced for every order.
      </p>
      <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search dishes" className={`${input} sm:max-w-xs mb-4`} />
      {items.length === 0 && <p className="text-sm text-amber-700 mb-3">Add stock items in the Stock tab first.</p>}

      <div className="space-y-3">
        {shown.map((r) => (
          <div key={r.menuItemId} className="bg-white rounded-xl border p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-semibold text-gray-900">{r.name} <span className="text-xs font-normal text-gray-500">· {r.category} · {rupees(r.price)}</span></p>
                {r.lines.length > 0 ? (
                  <p className="text-xs text-gray-600 mt-0.5">
                    {r.lines.map((l) => `${l.name} ${qtyText(l.qty, l.unit)}`).join(" + ")}
                  </p>
                ) : (
                  <p className="text-xs text-gray-400 mt-0.5">No recipe</p>
                )}
              </div>
              <div className="flex items-center gap-3">
                {r.plateCost > 0 && (
                  <p className="text-xs text-right">
                    <span className="block text-gray-500">Cost per plate</span>
                    <b>{rupees(r.plateCost)}</b>
                    {r.foodCostPct != null && (
                      <span className={`ml-1 ${r.foodCostPct > 40 ? "text-red-600" : "text-emerald-600"}`}>({r.foodCostPct}%)</span>
                    )}
                  </p>
                )}
                {canManage && editing !== r.menuItemId && items.length > 0 && (
                  <button onClick={() => startEdit(r)} className="px-3 py-1.5 rounded-lg bg-[#E8F3FE] text-[#1558B0] text-sm font-medium">
                    {r.lines.length ? "Edit" : "+ Recipe"}
                  </button>
                )}
              </div>
            </div>

            {editing === r.menuItemId && (
              <div className="mt-3 border-t pt-3 space-y-2">
                {draft.map((d, i) => (
                  <div key={i} className="flex gap-2 items-center">
                    <select
                      value={d.stockItemId}
                      onChange={(e) => setDraft(draft.map((x, j) => (j === i ? { ...x, stockItemId: e.target.value } : x)))}
                      className={input}
                    >
                      <option value="">Choose stock item</option>
                      {items.map((s) => (
                        <option key={s.id} value={s.id}>{s.name} ({s.unit})</option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min={0}
                      step="any"
                      value={d.qty}
                      onChange={(e) => setDraft(draft.map((x, j) => (j === i ? { ...x, qty: e.target.value } : x)))}
                      placeholder="Qty"
                      className={`${input} w-28`}
                    />
                    <span className="text-xs text-gray-500 w-10">{unitOf(d.stockItemId)}</span>
                    <button onClick={() => setDraft(draft.filter((_, j) => j !== i))} className="text-red-500 text-sm"><X className="w-4 h-4" aria-hidden="true" /> </button>
                  </div>
                ))}
                <p className="text-xs text-gray-500">Use the stock item&apos;s unit — e.g. 200 g of paneer stocked in kg = 0.2</p>
                <div className="flex gap-2">
                  <button onClick={() => setDraft([...draft, { stockItemId: "", qty: "" }])} className="px-3 py-1.5 rounded-lg bg-gray-100 text-sm">+ Add ingredient</button>
                  <button onClick={() => save(r.menuItemId)} disabled={busy} className="px-4 py-1.5 rounded-lg bg-[#1E6FD9] disabled:bg-[#9CC4F0] text-white text-sm font-semibold">
                    {busy ? "Saving..." : "Save recipe"}
                  </button>
                  <button onClick={() => setEditing(null)} className="px-3 py-1.5 text-sm text-gray-500">Cancel</button>
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
