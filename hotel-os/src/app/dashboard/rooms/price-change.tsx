"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Undo2, X } from "lucide-react";
import { confirmDialog } from "@/components/dialogs";
import { api, inr, input } from "@/lib/hotel/ui";

type Field = "baseRate" | "weekendRate" | "extraBedRate";
interface Row {
  id: string;
  field: Field;
  name: string;
  before: number;
  after: number;
}

const FIELDS: [Field, string][] = [
  ["baseRate", "Normal rate"],
  ["weekendRate", "Weekend rate"],
  ["extraBedRate", "Extra bed"],
];
const chip = (on: boolean) => `h-9 px-3 rounded-full border text-sm ${on ? "bg-[#1E6FD9] border-[#1E6FD9] text-white" : "bg-white text-gray-700"}`;

// Saare room rates ek saath badlo — kaunse type, kaunsa rate, kitna, round off; pehle preview, phir lagao
export function RatesChangeDialog({ roomTypes, onClose, onDone }: { roomTypes: { id: string; name: string }[]; onClose: () => void; onDone: () => void }) {
  const [allTypes, setAllTypes] = useState(true);
  const [picked, setPicked] = useState<string[]>([]);
  const [fields, setFields] = useState<Field[]>(["baseRate", "weekendRate"]);
  const [mode, setMode] = useState<"percent" | "flat">("percent");
  const [direction, setDirection] = useState<1 | -1>(1);
  const [amount, setAmount] = useState("10");
  const [roundTo, setRoundTo] = useState(10);
  const [preview, setPreview] = useState<{ changes: Row[]; unchanged: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  // Kuch bhi badle toh purana preview hatao
  useEffect(() => setPreview(null), [allTypes, picked, fields, mode, direction, amount, roundTo]);

  const run = async (apply: boolean) => {
    setError("");
    if (!allTypes && picked.length === 0) return setError("Pick at least one room type");
    if (!fields.length) return setError("Pick which rates to change");
    if (!(Number(amount) > 0)) return setError("Enter how much to change");
    setBusy(true);
    const r = await api<{ changes: Row[]; unchanged: number; updated: number }>("/hotel/api/room-types/prices", "POST", {
      roomTypeIds: allTypes ? [] : picked,
      fields,
      mode,
      value: direction * Math.abs(Number(amount) || 0),
      roundTo,
      apply,
    });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    if (apply) {
      toast.success(`${r.data.updated} rate${r.data.updated === 1 ? "" : "s"} updated`);
      onDone();
    } else setPreview(r.data);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="bg-white w-full sm:max-w-lg max-h-[92vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl p-5 sm:p-6 grid gap-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-gray-900">Change room rates</h2>
          <button onClick={onClose} aria-label="Close" className="w-11 h-11 rounded-xl flex items-center justify-center text-gray-500 hover:bg-gray-100">
            <X className="w-6 h-6" />
          </button>
        </div>

        <div className="grid gap-2 text-sm font-medium text-gray-700">
          Which room types
          <div className="grid grid-cols-2 gap-2">
            {([[true, "All room types"], [false, "Some types"]] as const).map(([v, l]) => (
              <button key={l} type="button" onClick={() => setAllTypes(v)} className={`h-10 rounded-lg border font-semibold ${allTypes === v ? "bg-[#E8F3FE] border-[#1E6FD9] text-[#1558B0]" : "bg-white text-gray-700"}`}>
                {l}
              </button>
            ))}
          </div>
          {!allTypes && (
            <div className="flex flex-wrap gap-2">
              {roomTypes.map((t) => {
                const on = picked.includes(t.id);
                return (
                  <button key={t.id} type="button" aria-pressed={on} onClick={() => setPicked(on ? picked.filter((x) => x !== t.id) : [...picked, t.id])} className={chip(on)}>
                    {t.name}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="grid gap-2 text-sm font-medium text-gray-700">
          Which rates
          <div className="flex flex-wrap gap-2">
            {FIELDS.map(([f, l]) => {
              const on = fields.includes(f);
              return (
                <button key={f} type="button" aria-pressed={on} onClick={() => setFields(on ? fields.filter((x) => x !== f) : [...fields, f])} className={chip(on)}>
                  {l}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid gap-2 text-sm font-medium text-gray-700">
          How much
          <div className="flex flex-wrap gap-2">
            <div className="flex rounded-lg border border-gray-300 overflow-hidden h-11">
              {([[1, "Increase"], [-1, "Decrease"]] as const).map(([d, l]) => (
                <button key={l} type="button" onClick={() => setDirection(d)} className={`px-3 text-sm font-semibold ${direction === d ? "bg-[#1E6FD9] text-white" : "bg-white text-gray-700"}`}>
                  {l}
                </button>
              ))}
            </div>
            <input type="number" inputMode="decimal" min={0} value={amount} onChange={(e) => setAmount(e.target.value)} aria-label="Amount" className={`${input} !w-24 h-11`} />
            <div className="flex rounded-lg border border-gray-300 overflow-hidden h-11">
              {([["percent", "%"], ["flat", "₹"]] as const).map(([m, l]) => (
                <button key={m} type="button" onClick={() => setMode(m)} className={`w-11 text-sm font-semibold ${mode === m ? "bg-[#1E6FD9] text-white" : "bg-white text-gray-700"}`}>
                  {l}
                </button>
              ))}
            </div>
          </div>
        </div>

        <label className="grid gap-1 text-sm font-medium text-gray-700">
          Round new rates to
          <select value={roundTo} onChange={(e) => setRoundTo(Number(e.target.value))} className={`${input} bg-white`}>
            <option value={1}>Nearest ₹1</option>
            <option value={10}>Nearest ₹10</option>
            <option value={50}>Nearest ₹50</option>
            <option value={100}>Nearest ₹100</option>
          </select>
        </label>

        {error && <p className="text-sm text-red-600" role="alert">{error}</p>}

        {!preview ? (
          <button onClick={() => run(false)} disabled={busy} className="h-12 rounded-xl bg-gray-900 text-white font-semibold disabled:opacity-60">
            {busy ? "Checking…" : "Preview new rates"}
          </button>
        ) : (
          <>
            <div>
              <p className="text-sm font-semibold text-gray-900 mb-2">
                {preview.changes.length} rate{preview.changes.length === 1 ? "" : "s"} will change
                {preview.unchanged ? <span className="font-normal text-gray-500"> · {preview.unchanged} stay the same</span> : null}
              </p>
              <div className="max-h-56 overflow-y-auto border rounded-lg divide-y text-sm">
                {preview.changes.map((r) => (
                  <div key={`${r.id}-${r.field}`} className="flex justify-between gap-3 px-3 py-2">
                    <span className="truncate">{r.name}</span>
                    <span className="shrink-0">
                      <span className="text-gray-400 line-through mr-2">{inr(r.before)}</span>
                      <b className={r.after > r.before ? "text-emerald-700" : "text-red-700"}>{inr(r.after)}</b>
                    </span>
                  </div>
                ))}
              </div>
            </div>
            <button
              onClick={async () => {
                if (await confirmDialog(`Change ${preview.changes.length} rates now? New bookings will use the new rates.`, { confirmLabel: "Apply" })) run(true);
              }}
              disabled={busy || preview.changes.length === 0}
              className="h-12 rounded-xl bg-[#1E6FD9] hover:bg-[#1558B0] text-white font-semibold disabled:opacity-60"
            >
              {busy ? "Applying…" : "Apply new rates"}
            </button>
          </>
        )}
        <p className="text-xs text-gray-500 -mt-2">Existing bookings keep their rate. Special-day rates in the Rate calendar do not change. You can undo the last change from this page.</p>
      </div>
    </div>
  );
}

// Rooms & rates page pe — aakhri badlav wapas
export function UndoRatesChange({ refreshKey, onDone }: { refreshKey: number; onDone: () => void }) {
  const [last, setLast] = useState<{ summary: string } | null>(null);
  useEffect(() => {
    api<{ summary: string } | null>("/hotel/api/room-types/prices").then((r) => setLast(r.ok ? r.data : null));
  }, [refreshKey]);
  if (!last) return null;
  const undo = async () => {
    if (!(await confirmDialog(`Undo the last rate change (${last.summary})?`, { confirmLabel: "Undo" }))) return;
    const r = await api<{ restored: number }>("/hotel/api/room-types/prices", "DELETE");
    if (!r.ok) return toast.error(r.error);
    toast.success(`Old rates restored (${r.data.restored})`);
    setLast(null);
    onDone();
  };
  return (
    <p className="text-sm text-gray-600 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 mb-4 flex flex-wrap items-center gap-2">
      Last rate change: <b>{last.summary}</b>
      <button onClick={undo} className="ml-auto inline-flex items-center gap-1 font-semibold text-[#1E6FD9]">
        <Undo2 className="w-4 h-4" aria-hidden="true" /> Undo
      </button>
    </p>
  );
}
