"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Undo2, X } from "lucide-react";
import { confirmDialog } from "@/components/dialogs";

interface Row {
  kind: "item" | "variant";
  id: string;
  name: string;
  before: number;
  after: number;
}

const input = "h-11 px-3 border border-gray-300 rounded-lg text-sm";

// Sab daam ek saath badlo — kis par, kitna, round off; pehle preview, phir lagao
export function PriceChangeDialog({ categories, onClose, onDone }: { categories: { id: string; name: string }[]; onClose: () => void; onDone: () => void }) {
  const [allMenu, setAllMenu] = useState(true);
  const [picked, setPicked] = useState<string[]>([]);
  const [mode, setMode] = useState<"percent" | "flat">("percent");
  const [direction, setDirection] = useState<1 | -1>(1);
  const [amount, setAmount] = useState("5");
  const [roundTo, setRoundTo] = useState(5);
  const [preview, setPreview] = useState<{ changes: Row[]; unchanged: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  // Kuch bhi badle toh purana preview hatao
  useEffect(() => setPreview(null), [allMenu, picked, mode, direction, amount, roundTo]);

  const body = (apply: boolean) => ({
    categoryIds: allMenu ? [] : picked,
    mode,
    value: direction * Math.abs(Number(amount) || 0),
    roundTo,
    apply,
  });

  const run = async (apply: boolean) => {
    setError("");
    if (!allMenu && picked.length === 0) return setError("Pick at least one category");
    if (!(Number(amount) > 0)) return setError("Enter how much to change");
    setBusy(true);
    try {
      const j = await (await fetch("/billiard/api/menu/prices", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body(apply)) })).json();
      if (!j.success) return setError(j.error || "Could not change prices");
      if (apply) {
        toast.success(`${j.data.updated} prices updated — guests see them now`);
        onDone();
      } else setPreview(j.data);
    } catch {
      setError("Network problem — please try again");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="bg-white w-full sm:max-w-lg max-h-[92vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl p-5 sm:p-6 grid gap-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold">Change prices</h2>
          <button onClick={onClose} aria-label="Close" className="w-11 h-11 rounded-xl flex items-center justify-center text-gray-500 hover:bg-gray-100">
            <X className="w-6 h-6" />
          </button>
        </div>

        <div className="grid gap-2 text-sm font-medium">
          Which dishes
          <div className="grid grid-cols-2 gap-2">
            {([[true, "Whole menu"], [false, "Some categories"]] as const).map(([v, l]) => (
              <button key={l} type="button" onClick={() => setAllMenu(v)} className={`h-10 rounded-lg border font-semibold ${allMenu === v ? "bg-[#E8F3FE] border-[#1E6FD9] text-[#1558B0]" : "bg-white text-gray-700"}`}>
                {l}
              </button>
            ))}
          </div>
          {!allMenu && (
            <div className="flex flex-wrap gap-2">
              {categories.map((c) => {
                const on = picked.includes(c.id);
                return (
                  <button key={c.id} type="button" onClick={() => setPicked(on ? picked.filter((x) => x !== c.id) : [...picked, c.id])} className={`h-9 px-3 rounded-full border text-sm ${on ? "bg-orange-500 border-orange-500 text-white" : "bg-white text-gray-700"}`}>
                    {c.name}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="grid gap-2 text-sm font-medium">
          How much
          <div className="flex flex-wrap gap-2">
            <div className="flex rounded-lg border border-gray-300 overflow-hidden h-11">
              {([[1, "Increase"], [-1, "Decrease"]] as const).map(([d, l]) => (
                <button key={l} type="button" onClick={() => setDirection(d)} className={`px-3 text-sm font-semibold ${direction === d ? "bg-[#1E6FD9] text-white" : "bg-white text-gray-700"}`}>
                  {l}
                </button>
              ))}
            </div>
            <input type="number" inputMode="decimal" min={0} value={amount} onChange={(e) => setAmount(e.target.value)} aria-label="Amount" className={`${input} w-24`} />
            <div className="flex rounded-lg border border-gray-300 overflow-hidden h-11">
              {([["percent", "%"], ["flat", "₹"]] as const).map(([m, l]) => (
                <button key={m} type="button" onClick={() => setMode(m)} className={`w-11 text-sm font-semibold ${mode === m ? "bg-[#1E6FD9] text-white" : "bg-white text-gray-700"}`}>
                  {l}
                </button>
              ))}
            </div>
          </div>
        </div>

        <label className="grid gap-1 text-sm font-medium">
          Round new prices to
          <select value={roundTo} onChange={(e) => setRoundTo(Number(e.target.value))} className={`${input} bg-white`}>
            <option value={1}>Nearest ₹1</option>
            <option value={5}>Nearest ₹5</option>
            <option value={10}>Nearest ₹10</option>
          </select>
        </label>

        {error && <p className="text-sm text-red-600" role="alert">{error}</p>}

        {!preview ? (
          <button onClick={() => run(false)} disabled={busy} className="h-12 rounded-xl bg-gray-900 text-white font-semibold disabled:opacity-60">
            {busy ? "Checking…" : "Preview new prices"}
          </button>
        ) : (
          <>
            <div>
              <p className="text-sm font-semibold mb-2">
                {preview.changes.length} price{preview.changes.length === 1 ? "" : "s"} will change
                {preview.unchanged ? <span className="font-normal text-gray-500"> · {preview.unchanged} stay the same</span> : null}
              </p>
              <div className="max-h-56 overflow-y-auto border rounded-lg divide-y text-sm">
                {preview.changes.map((r) => (
                  <div key={`${r.kind}-${r.id}`} className="flex justify-between gap-3 px-3 py-2">
                    <span className="truncate">{r.name}</span>
                    <span className="shrink-0">
                      <span className="text-gray-400 line-through mr-2">₹{r.before}</span>
                      <b className={r.after > r.before ? "text-emerald-700" : "text-red-700"}>₹{r.after}</b>
                    </span>
                  </div>
                ))}
              </div>
            </div>
            <button
              onClick={async () => {
                if (await confirmDialog(`Change ${preview.changes.length} prices now? Guests will see the new prices immediately.`, { confirmLabel: "Apply" })) run(true);
              }}
              disabled={busy || preview.changes.length === 0}
              className="h-12 rounded-xl bg-[#1E6FD9] hover:bg-[#1558B0] text-white font-semibold disabled:opacity-60"
            >
              {busy ? "Applying…" : "Apply new prices"}
            </button>
          </>
        )}
        <p className="text-xs text-gray-500 -mt-2">Sizes (Half / Full) change too. You can undo the last change from the Menu page.</p>
      </div>
    </div>
  );
}

// Menu page pe — aakhri badlav wapas
export function UndoPriceChange({ refreshKey, onDone }: { refreshKey: number; onDone: () => void }) {
  const [last, setLast] = useState<{ summary: string; createdAt: string } | null>(null);
  useEffect(() => {
    fetch("/billiard/api/menu/prices")
      .then((r) => r.json())
      .then((j) => setLast(j.success ? j.data : null))
      .catch(() => {});
  }, [refreshKey]);
  if (!last) return null;
  const undo = async () => {
    if (!(await confirmDialog(`Undo the last price change (${last.summary})?`, { confirmLabel: "Undo" }))) return;
    try {
      const j = await (await fetch("/billiard/api/menu/prices", { method: "DELETE" })).json();
      if (!j.success) return toast.error(j.error || "Could not undo");
      toast.success(`Old prices restored (${j.data.restored})`);
      setLast(null);
      onDone();
    } catch {
      toast.error("Network problem — please try again");
    }
  };
  return (
    <p className="text-sm text-gray-600 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 mb-4 flex flex-wrap items-center gap-2">
      Last price change: <b>{last.summary}</b>
      <button onClick={undo} className="ml-auto inline-flex items-center gap-1 font-semibold text-[#1E6FD9]">
        <Undo2 className="w-4 h-4" aria-hidden="true" /> Undo
      </button>
    </p>
  );
}
