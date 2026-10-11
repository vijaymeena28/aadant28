"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Boxes, History, Trash2, TriangleAlert, X } from "lucide-react";
import { confirmDialog, promptDialog } from "@/components/dialogs";
import { usePolling } from "@/lib/use-polling";
import { PageSkeleton } from "@/app/dashboard/page-skeleton";
import { api, btnPrimary, btnSoft, input, peekApi } from "@/lib/hotel/ui";

// Saaman ka stock — paani, soap, towel, minibar. Aaya (kharida) / Istemal / Gin ke sahi. Free item Done pe apne aap ghatta hai
interface Stock {
  id: string;
  name: string;
  unit: string;
  quantity: number;
  lowAt: number;
  low: boolean;
}
interface Move {
  id: string;
  change: number;
  reason: string;
  note: string | null;
  by: string;
  at: string;
}

const REASON: Record<string, string> = { IN: "Bought / received", USE: "Used", ADJUST: "Counted", GUEST: "Given to guest" };
const num = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(2));

export default function StockPage() {
  const [data, setData] = useState<{ canEdit: boolean; items: Stock[] } | null>(() => peekApi("/hotel/api/stock"));
  const [f, setF] = useState({ name: "", unit: "pcs", quantity: "", lowAt: "" });
  const [history, setHistory] = useState<{ item: Stock; moves: Move[] } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    const r = await api<{ canEdit: boolean; items: Stock[] }>("/hotel/api/stock");
    if (r.ok) setData(r.data);
  };
  usePolling(load, 30000);

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const r = await api("/hotel/api/stock", "POST", { ...f, quantity: f.quantity || 0, lowAt: f.lowAt || 0 });
    setBusy(false);
    if (!r.ok) return toast.error(r.error);
    setF({ name: "", unit: f.unit, quantity: "", lowAt: "" });
    load();
  };

  const move = async (s: Stock, reason: "IN" | "USE" | "ADJUST") => {
    const title = reason === "IN" ? `How many ${s.unit} of ${s.name} came in?` : reason === "USE" ? `How many ${s.unit} of ${s.name} were used?` : `Count ${s.name} — how many ${s.unit} are there now?`;
    const q = await promptDialog(title, reason === "ADJUST" ? num(s.quantity) : "", { inputType: "number", confirmLabel: "Save" });
    if (q === null || q.trim() === "" || Number(q) < 0) return;
    const r = await api<{ quantity: number }>("/hotel/api/stock/move", "POST", { stockId: s.id, reason, quantity: q });
    if (!r.ok) return toast.error(r.error);
    toast.success(`${s.name}: ${num(r.data.quantity)} ${s.unit}`);
    load();
  };

  const setLow = async (s: Stock) => {
    const v = await promptDialog(`Alert me when ${s.name} is at or below (${s.unit})`, num(s.lowAt), { inputType: "number" });
    if (v === null || v.trim() === "") return;
    const r = await api("/hotel/api/stock", "PATCH", { id: s.id, lowAt: v });
    if (!r.ok) return toast.error(r.error);
    load();
  };

  const remove = async (s: Stock) => {
    if (!(await confirmDialog(`Remove ${s.name} from the stock list?`))) return;
    const r = await api(`/hotel/api/stock?id=${s.id}`, "DELETE");
    if (!r.ok) return toast.error(r.error);
    load();
  };

  const showHistory = async (s: Stock) => {
    const r = await api<Move[]>(`/hotel/api/stock/move?stockId=${s.id}`);
    if (!r.ok) return toast.error(r.error);
    setHistory({ item: s, moves: r.data });
  };

  if (!data) return <PageSkeleton />;
  const low = data.items.filter((i) => i.low);

  return (
    <div className="max-w-4xl">
      <h1 className="text-2xl font-bold text-gray-900 mb-1">Stock</h1>
      <p className="text-gray-500 mb-4">Water, soap, towels, minibar. Free items linked in Room service → Items &amp; guest info go down by themselves when delivered.</p>

      {low.length > 0 && (
        <p className="mb-4 rounded-xl border border-red-200 bg-red-50 text-red-700 p-3 text-sm flex items-center gap-2">
          <TriangleAlert className="w-4 h-4 shrink-0" aria-hidden="true" /> Low: {low.map((i) => `${i.name} (${num(i.quantity)} ${i.unit})`).join(", ")}
        </p>
      )}

      {data.canEdit && (
        <form onSubmit={add} className="bg-white rounded-xl border border-gray-200 p-4 mb-4 grid sm:grid-cols-[1fr_6rem_7rem_7rem_auto] gap-2">
          <input className={input} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Item, e.g. Water bottle" aria-label="Item name" required maxLength={60} />
          <input className={input} value={f.unit} onChange={(e) => setF({ ...f, unit: e.target.value })} placeholder="Unit" aria-label="Unit" maxLength={20} />
          <input className={input} type="number" min={0} value={f.quantity} onChange={(e) => setF({ ...f, quantity: e.target.value })} placeholder="Now have" aria-label="Quantity now" />
          <input className={input} type="number" min={0} value={f.lowAt} onChange={(e) => setF({ ...f, lowAt: e.target.value })} placeholder="Alert at" aria-label="Alert at" />
          <button disabled={busy} className={btnPrimary}>+ Add</button>
        </form>
      )}

      {data.items.length === 0 ? (
        <div className="bg-white rounded-xl border border-gray-200 p-10 text-center text-gray-500">
          <Boxes className="w-10 h-10 mx-auto text-gray-300 mb-3" strokeWidth={1.5} aria-hidden="true" />
          No stock items yet.
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-gray-200 divide-y">
          {data.items.map((s) => (
            <div key={s.id} className="flex flex-wrap items-center gap-3 p-3">
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-gray-900">{s.name}</p>
                <button onClick={() => data.canEdit && setLow(s)} className="text-xs text-gray-500 hover:underline">Alert at {num(s.lowAt)} {s.unit}</button>
              </div>
              <p className={`text-xl font-bold ${s.low ? "text-red-600" : "text-gray-900"}`}>{num(s.quantity)} <span className="text-sm font-normal text-gray-500">{s.unit}</span></p>
              <div className="flex flex-wrap gap-1.5">
                <button onClick={() => move(s, "IN")} className="px-3 py-2 rounded-lg bg-green-50 text-green-800 text-sm font-medium">+ Came in</button>
                <button onClick={() => move(s, "USE")} className="px-3 py-2 rounded-lg bg-amber-50 text-amber-800 text-sm font-medium">− Used</button>
                <button onClick={() => move(s, "ADJUST")} className={btnSoft}>Count</button>
                <button onClick={() => showHistory(s)} aria-label={`History of ${s.name}`} className="w-10 h-10 rounded-lg hover:bg-gray-100 flex items-center justify-center text-gray-600"><History className="w-4 h-4" /></button>
                {data.canEdit && <button onClick={() => remove(s)} aria-label={`Remove ${s.name}`} className="w-10 h-10 rounded-lg hover:bg-red-50 text-red-600 flex items-center justify-center"><Trash2 className="w-4 h-4" /></button>}
              </div>
            </div>
          ))}
        </div>
      )}

      {history && (
        <div className="fixed inset-0 bg-black/50 flex items-end sm:items-center justify-center z-50 sm:p-4" onClick={() => setHistory(null)}>
          <div className="bg-white rounded-t-2xl sm:rounded-2xl p-5 max-w-md w-full max-h-[85vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-lg font-bold text-gray-900">{history.item.name}</h3>
              <button onClick={() => setHistory(null)} className="w-9 h-9 -mr-2 flex items-center justify-center text-gray-500" aria-label="Close"><X className="w-5 h-5" /></button>
            </div>
            {history.moves.length === 0 ? (
              <p className="text-sm text-gray-500">No changes yet.</p>
            ) : (
              <ul className="divide-y text-sm">
                {history.moves.map((m) => (
                  <li key={m.id} className="py-2 flex justify-between gap-3">
                    <span>
                      <span className="block text-gray-900">{REASON[m.reason] ?? m.reason}{m.note ? ` · ${m.note}` : ""}</span>
                      <span className="text-xs text-gray-500">{new Date(m.at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })} · {m.by}</span>
                    </span>
                    <span className={`font-semibold ${m.change < 0 ? "text-red-600" : "text-green-700"}`}>{m.change > 0 ? "+" : ""}{num(m.change)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
