"use client";

import { confirmDialog } from "@/components/dialogs";
import { useState } from "react";
import { api, input, qtyText, rupees, type StockItem, type Supplier } from "./shared";
import { Pencil, Trash2, TriangleAlert, X } from "lucide-react";

type Action = { kind: "purchase" | "wastage" | "count" | "history" | "edit"; item: StockItem } | null;

interface Move {
  id: string;
  type: string;
  qty: number;
  unit: string;
  unitCost: number | null;
  totalCost: number | null;
  reason: string | null;
  billNo: string | null;
  supplier: string | null;
  createdAt: string;
}

const MOVE_LABEL: Record<string, string> = {
  OPENING: "Opening stock",
  PURCHASE: "Purchase",
  SALE: "Used in orders",
  SALE_REVERSAL: "Order cancelled — returned",
  WASTAGE: "Wastage",
  ADJUSTMENT: "Stock count correction",
};

const emptyItem = { name: "", unit: "kg", category: "", lowStockLevel: "", supplierId: "", openingQty: "", openingCost: "" };

export function StockTab({
  items,
  suppliers,
  canManage,
  reload,
}: {
  items: StockItem[];
  suppliers: Supplier[];
  canManage: boolean;
  reload: () => void;
}) {
  const [search, setSearch] = useState("");
  const [onlyLow, setOnlyLow] = useState(false);
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState(emptyItem);
  const [action, setAction] = useState<Action>(null);
  const [f, setF] = useState({ qty: "", cost: "", supplierId: "", billNo: "", reason: "", level: "", category: "" });
  const [history, setHistory] = useState<Move[]>([]);
  const [busy, setBusy] = useState(false);

  const shown = items.filter(
    (i) => (!onlyLow || i.low) && (!search.trim() || `${i.name} ${i.category || ""}`.toLowerCase().includes(search.trim().toLowerCase()))
  );

  const open = async (kind: NonNullable<Action>["kind"], item: StockItem) => {
    setAction({ kind, item });
    setF({
      qty: kind === "count" ? String(item.currentQty) : "",
      cost: item.avgCost ? String(item.avgCost) : "",
      supplierId: item.supplierId || "",
      billNo: "",
      reason: "",
      level: String(item.lowStockLevel),
      category: item.category || "",
    });
    if (kind === "history") {
      setHistory([]);
      const d = await api(`/billiard/api/inventory/moves?stockItemId=${item.id}`);
      if (d.success) setHistory(d.data);
    }
  };

  const addItem = async () => {
    setBusy(true);
    const d = await api("/billiard/api/inventory/items", "POST", {
      name: form.name,
      unit: form.unit,
      category: form.category || undefined,
      lowStockLevel: parseFloat(form.lowStockLevel) || 0,
      supplierId: form.supplierId || null,
      openingQty: parseFloat(form.openingQty) || 0,
      openingCost: parseFloat(form.openingCost) || 0,
    });
    setBusy(false);
    if (d.success) {
      setForm(emptyItem);
      setAdding(false);
      reload();
    }
  };

  const submit = async () => {
    if (!action) return;
    const { kind, item } = action;
    setBusy(true);
    let d: { success: boolean };
    if (kind === "edit") {
      d = await api("/billiard/api/inventory/items", "PATCH", { id: item.id, lowStockLevel: parseFloat(f.level) || 0, category: f.category || null });
    } else if (kind === "purchase") {
      d = await api("/billiard/api/inventory/moves", "POST", {
        action: "purchase",
        stockItemId: item.id,
        qty: parseFloat(f.qty) || 0,
        unitCost: parseFloat(f.cost) || 0,
        supplierId: f.supplierId || null,
        billNo: f.billNo || undefined,
      });
    } else if (kind === "wastage") {
      d = await api("/billiard/api/inventory/moves", "POST", { action: "wastage", stockItemId: item.id, qty: parseFloat(f.qty) || 0, reason: f.reason });
    } else {
      d = await api("/billiard/api/inventory/moves", "POST", { action: "count", stockItemId: item.id, countedQty: parseFloat(f.qty) || 0 });
    }
    setBusy(false);
    if (d.success) {
      setAction(null);
      reload();
    }
  };

  const remove = async (item: StockItem) => {
    if (!(await confirmDialog(`Delete "${item.name}"? It will also be removed from recipes. History is kept.`))) return;
    const d = await api(`/billiard/api/inventory/items?id=${item.id}`, "DELETE");
    if (d.success) reload();
  };

  const lowCount = items.filter((i) => i.low).length;

  return (
    <div>
      {lowCount > 0 && (
        <button onClick={() => setOnlyLow(!onlyLow)} className="w-full text-left bg-red-50 border border-red-200 rounded-xl p-3 mb-4 text-sm text-red-700">
          <TriangleAlert className="w-4 h-4" aria-hidden="true" /> <b>{lowCount} item{lowCount > 1 ? "s are" : " is"} low on stock</b> — {onlyLow ? "show all items" : "tap to see them"}
        </button>
      )}

      <div className="flex flex-col sm:flex-row gap-2 mb-4">
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search stock items" className={`${input} sm:max-w-xs`} />
        {canManage && (
          <button onClick={() => setAdding(!adding)} className="px-4 py-2 bg-[#1E6FD9] hover:bg-[#1558B0] text-white font-medium rounded-lg text-sm">
            + Add stock item
          </button>
        )}
      </div>

      {adding && (
        <div className="bg-[#F6FAFF] border rounded-xl p-4 mb-4">
          <div className="grid sm:grid-cols-3 gap-3">
            <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Name (e.g. Paneer)" className={input} />
            <select value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} className={input}>
              <option value="kg">kg</option>
              <option value="g">gram</option>
              <option value="l">litre</option>
              <option value="ml">ml</option>
              <option value="pcs">pieces</option>
            </select>
            <input value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} placeholder="Category (e.g. Dairy)" className={input} />
            <input type="number" min={0} value={form.openingQty} onChange={(e) => setForm({ ...form, openingQty: e.target.value })} placeholder={`Current stock (${form.unit})`} className={input} />
            <input type="number" min={0} value={form.openingCost} onChange={(e) => setForm({ ...form, openingCost: e.target.value })} placeholder={`Rate per ${form.unit} (₹)`} className={input} />
            <input type="number" min={0} value={form.lowStockLevel} onChange={(e) => setForm({ ...form, lowStockLevel: e.target.value })} placeholder={`Alert below (${form.unit})`} className={input} />
            <select value={form.supplierId} onChange={(e) => setForm({ ...form, supplierId: e.target.value })} className={input}>
              <option value="">Supplier (optional)</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </div>
          <button onClick={addItem} disabled={busy} className="mt-3 px-5 py-2 bg-[#1E6FD9] disabled:bg-[#9CC4F0] text-white font-medium rounded-lg text-sm">
            {busy ? "Saving..." : "Save item"}
          </button>
        </div>
      )}

      {items.length === 0 ? (
        <div className="bg-white rounded-xl border p-10 text-center text-gray-500">
          No stock items yet. {canManage ? "Add paneer, milk, oil… to start tracking." : ""}
        </div>
      ) : (
        <>
        {/* Phone pe cards — table side-scroll nahi */}
        <div className="md:hidden space-y-3">
          {shown.map((i) => (
            <div key={i.id} className={`bg-white rounded-xl border p-4 ${i.low ? "border-red-200 bg-red-50/60" : ""}`}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-medium text-gray-900">{i.name}</p>
                  {i.category && <p className="text-xs text-gray-500">{i.category}</p>}
                </div>
                <p className={`text-sm font-semibold text-right ${i.low ? "text-red-600" : "text-gray-900"}`}>
                  {qtyText(i.currentQty, i.unit)} {i.low && <TriangleAlert className="w-4 h-4 text-red-600" aria-label="Low stock" />}
                </p>
              </div>
              <p className="text-xs text-gray-500 mt-1">
                Alert below {i.lowStockLevel > 0 ? qtyText(i.lowStockLevel, i.unit) : "—"}
                {i.avgCost > 0 && ` · ${rupees(i.avgCost)}/${i.unit}`}
                {i.value > 0 && ` · Value ${rupees(i.value)}`}
              </p>
              <div className="flex flex-wrap gap-2 mt-3 text-sm">
                {canManage && (
                  <button onClick={() => open("purchase", i)} className="px-3 h-10 rounded-lg bg-emerald-50 text-emerald-700 font-semibold">+ Stock in</button>
                )}
                <button onClick={() => open("wastage", i)} className="px-3 h-10 rounded-lg bg-red-50 text-red-600 font-semibold">− Wastage</button>
                {canManage && (
                  <button onClick={() => open("count", i)} className="px-3 h-10 rounded-lg bg-gray-100 text-gray-700">Count</button>
                )}
                <button onClick={() => open("history", i)} className="px-3 h-10 rounded-lg bg-gray-100 text-gray-700">History</button>
                {canManage && (
                  <>
                    <button onClick={() => open("edit", i)} aria-label={`Edit ${i.name}`} className="w-10 h-10 rounded-lg bg-gray-100"><Pencil className="w-4 h-4" aria-hidden="true" /> </button>
                    <button onClick={() => remove(i)} aria-label={`Delete ${i.name}`} className="w-10 h-10 rounded-lg bg-red-50"><Trash2 className="w-4 h-4" aria-hidden="true" /> </button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>

        <div className="hidden md:block bg-white rounded-xl border overflow-x-auto">
          <table className="w-full min-w-[760px]">
            <thead className="bg-gray-50 border-b">
              <tr>
                {["Item", "In stock", "Alert below", "Avg rate", "Value", ""].map((h) => (
                  <th key={h} className="text-left px-4 py-2.5 text-xs font-semibold text-gray-500 uppercase">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y">
              {shown.map((i) => (
                <tr key={i.id} className={i.low ? "bg-red-50/60" : ""}>
                  <td className="px-4 py-2.5">
                    <p className="font-medium text-gray-900">{i.name}</p>
                    {i.category && <p className="text-xs text-gray-500">{i.category}</p>}
                  </td>
                  <td className={`px-4 py-2.5 text-sm font-semibold ${i.low ? "text-red-600" : "text-gray-900"}`}>
                    {qtyText(i.currentQty, i.unit)} {i.low && <TriangleAlert className="w-4 h-4 text-red-600" aria-label="Low stock" />}
                  </td>
                  <td className="px-4 py-2.5 text-sm text-gray-600">{i.lowStockLevel > 0 ? qtyText(i.lowStockLevel, i.unit) : "—"}</td>
                  <td className="px-4 py-2.5 text-sm text-gray-600">{i.avgCost > 0 ? `${rupees(i.avgCost)}/${i.unit}` : "—"}</td>
                  <td className="px-4 py-2.5 text-sm text-gray-600">{i.value > 0 ? rupees(i.value) : "—"}</td>
                  <td className="px-4 py-2.5 text-right whitespace-nowrap text-xs space-x-2">
                    {canManage && (
                      <button onClick={() => open("purchase", i)} className="px-2.5 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 font-semibold">+ Stock in</button>
                    )}
                    <button onClick={() => open("wastage", i)} className="px-2.5 py-1.5 rounded-lg bg-red-50 text-red-600 font-semibold">− Wastage</button>
                    {canManage && (
                      <button onClick={() => open("count", i)} className="px-2.5 py-1.5 rounded-lg bg-gray-100 text-gray-700">Count</button>
                    )}
                    <button onClick={() => open("history", i)} className="px-2.5 py-1.5 rounded-lg bg-gray-100 text-gray-700">History</button>
                    {canManage && (
                      <>
                        <button onClick={() => open("edit", i)} className="text-gray-500"><Pencil className="w-4 h-4" aria-hidden="true" /> </button>
                        <button onClick={() => remove(i)} className="text-red-500"><Trash2 className="w-4 h-4" aria-hidden="true" /> </button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        </>
      )}

      {action && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-end sm:items-center justify-center sm:p-4">
          <div className="bg-white rounded-t-2xl sm:rounded-2xl p-5 sm:p-6 max-w-md w-full max-h-[90vh] overflow-y-auto">
            <div className="flex flex-wrap justify-between mb-1 gap-2">
              <h2 className="text-lg font-bold text-gray-900">
                {action.kind === "purchase" && "Stock in (purchase)"}
                {action.kind === "wastage" && "Record wastage"}
                {action.kind === "count" && "Stock count"}
                {action.kind === "history" && "History"}
                {action.kind === "edit" && "Edit item"}
              </h2>
              <button onClick={() => setAction(null)} className="text-gray-400 text-xl"><X className="w-4 h-4" aria-hidden="true" /> </button>
            </div>
            <p className="text-sm text-gray-500 mb-4">
              {action.item.name} · in stock {qtyText(action.item.currentQty, action.item.unit)}
            </p>

            {action.kind === "history" ? (
              history.length === 0 ? (
                <p className="text-sm text-gray-500">No entries yet.</p>
              ) : (
                <div className="divide-y text-sm">
                  {history.map((m) => (
                    <div key={m.id} className="py-2 flex flex-wrap justify-between gap-3">
                      <div>
                        <p className="font-medium text-gray-900">{MOVE_LABEL[m.type] || m.type}</p>
                        <p className="text-xs text-gray-500">
                          {new Date(m.createdAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" })}
                          {m.supplier && ` · ${m.supplier}`}
                          {m.billNo && ` · Bill ${m.billNo}`}
                          {m.reason && m.type !== "SALE" && ` · ${m.reason}`}
                        </p>
                      </div>
                      <p className={`font-semibold whitespace-nowrap ${m.qty >= 0 ? "text-emerald-600" : "text-red-600"}`}>
                        {m.qty >= 0 ? "+" : "−"}
                        {qtyText(Math.abs(m.qty), m.unit)}
                      </p>
                    </div>
                  ))}
                </div>
              )
            ) : (
              <>
                {action.kind === "edit" ? (
                  <div className="space-y-3">
                    <div>
                      <label className="block text-xs text-gray-500 mb-1">Alert when stock is below ({action.item.unit})</label>
                      <input type="number" min={0} value={f.level} onChange={(e) => setF({ ...f, level: e.target.value })} className={input} />
                    </div>
                    <div>
                      <label className="block text-xs text-gray-500 mb-1">Category</label>
                      <input value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} className={input} />
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div>
                      <label className="block text-xs text-gray-500 mb-1">
                        {action.kind === "count" ? `Actual stock after counting (${action.item.unit})` : `Quantity (${action.item.unit})`}
                      </label>
                      <input type="number" min={0} step="any" value={f.qty} onChange={(e) => setF({ ...f, qty: e.target.value })} className={input} autoFocus />
                    </div>
                    {action.kind === "purchase" && (
                      <>
                        <div>
                          <label className="block text-xs text-gray-500 mb-1">Rate per {action.item.unit} (₹)</label>
                          <input type="number" min={0} step="any" value={f.cost} onChange={(e) => setF({ ...f, cost: e.target.value })} className={input} />
                          {parseFloat(f.qty) > 0 && parseFloat(f.cost) > 0 && (
                            <p className="text-xs text-gray-500 mt-1">Bill total {rupees(parseFloat(f.qty) * parseFloat(f.cost))}</p>
                          )}
                        </div>
                        <select value={f.supplierId} onChange={(e) => setF({ ...f, supplierId: e.target.value })} className={input}>
                          <option value="">Supplier (optional)</option>
                          {suppliers.map((s) => (
                            <option key={s.id} value={s.id}>{s.name}</option>
                          ))}
                        </select>
                        <input value={f.billNo} onChange={(e) => setF({ ...f, billNo: e.target.value })} placeholder="Bill number (optional)" className={input} />
                      </>
                    )}
                    {action.kind === "wastage" && (
                      <div>
                        <label className="block text-xs text-gray-500 mb-1">Reason</label>
                        <div className="flex flex-wrap gap-1.5 mb-2">
                          {["Spoiled", "Spilled", "Staff meal", "Expired"].map((r) => (
                            <button key={r} onClick={() => setF({ ...f, reason: r })} className={`text-xs px-2.5 py-1 rounded-full border ${f.reason === r ? "bg-[#1E6FD9] text-white border-[#1E6FD9]" : ""}`}>
                              {r}
                            </button>
                          ))}
                        </div>
                        <input value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} placeholder="Or write a reason" className={input} />
                      </div>
                    )}
                    {action.kind === "count" && parseFloat(f.qty) >= 0 && f.qty !== "" && (
                      <p className="text-xs text-gray-500">
                        Difference: {qtyText(parseFloat(f.qty) - action.item.currentQty, action.item.unit)}
                      </p>
                    )}
                  </div>
                )}
                <button onClick={submit} disabled={busy} className="mt-5 w-full py-2.5 bg-[#1E6FD9] hover:bg-[#1558B0] disabled:bg-[#9CC4F0] text-white font-semibold rounded-lg">
                  {busy ? "Saving..." : "Save"}
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
