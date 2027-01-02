"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Wallet } from "lucide-react";
import { usePolling } from "@/lib/use-polling";
import { PageSkeleton } from "@/app/dashboard/page-skeleton";
import { api, btnPrimary, inr, input, peekApi } from "@/lib/hotel/ui";

// Cash drawer — shift shuru (drawer ka cash) → beech ke payment apne aap → band (gina hua cash, kam / zyada)
type Totals = Record<string, number>;
interface Current {
  id: string;
  openedAt: string;
  openedBy: string;
  openingCash: number;
  totals: Totals;
  payments: number;
  expectedCash: number;
}
interface Past {
  id: string;
  openedAt: string;
  closedAt: string;
  openedBy: string;
  closedBy: string;
  openingCash: number;
  totals: Totals | null;
  expectedCash: number;
  countedCash: number;
  difference: number;
  note: string | null;
}

const METHODS: [string, string][] = [["CASH", "Cash"], ["UPI", "UPI"], ["CARD", "Card"], ["ONLINE", "Online"], ["OTHER", "Other"]];
const when = (iso: string) => new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

export default function CashDrawerPage() {
  const [data, setData] = useState<{ current: Current | null; history: Past[]; readOnly?: boolean } | null>(() => peekApi("/hotel/api/cash-shift"));
  const [opening, setOpening] = useState("");
  const [counted, setCounted] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  const load = async () => {
    const r = await api<{ current: Current | null; history: Past[]; readOnly?: boolean }>("/hotel/api/cash-shift");
    if (r.ok) setData(r.data);
  };
  usePolling(load, 30000);

  const open = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const r = await api("/hotel/api/cash-shift", "POST", { openingCash: opening || 0 });
    setBusy(false);
    if (!r.ok) return toast.error(r.error);
    toast.success("Shift started");
    setOpening("");
    load();
  };

  const close = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const r = await api<{ expected: number; difference: number }>("/hotel/api/cash-shift", "PATCH", { countedCash: counted, note });
    setBusy(false);
    if (!r.ok) return toast.error(r.error);
    const d = r.data.difference;
    if (Math.abs(d) < 0.5) toast.success("Shift closed. Cash matches.");
    else toast.warning(`Shift closed. Cash is ${d < 0 ? "short" : "extra"} by ${inr(Math.abs(d))}.`, { duration: 10000 });
    setCounted("");
    setNote("");
    load();
  };

  if (!data) return <PageSkeleton />;
  const c = data.current;
  const diff = c && counted !== "" ? Math.round((Number(counted) - c.expectedCash) * 100) / 100 : null;

  return (
    <div className="max-w-4xl">
      <h1 className="text-2xl font-bold text-gray-900 mb-1">Cash drawer</h1>
      <p className="text-gray-500 mb-5">Start a shift with the cash in the drawer. Every payment taken during the shift is added by itself. Count the cash when you close.</p>

      {!c && data.readOnly ? (
        <p className="bg-white rounded-xl border border-gray-200 p-5 max-w-md text-sm text-gray-600">No shift is open right now. The front desk starts and closes the shift.</p>
      ) : !c ? (
        <form onSubmit={open} className="bg-white rounded-xl border border-gray-200 p-5 max-w-md">
          <h2 className="font-semibold text-gray-900 mb-1 flex items-center gap-2"><Wallet className="w-4 h-4 text-[#1E6FD9]" aria-hidden="true" /> Start shift</h2>
          <label className="block text-sm font-medium text-gray-700 mt-3">
            Cash in the drawer now (₹)
            <input type="number" min={0} step="1" className={`${input} mt-1`} value={opening} onChange={(e) => setOpening(e.target.value)} placeholder="0" />
          </label>
          <button disabled={busy} className={`${btnPrimary} mt-3`}>{busy ? "Starting…" : "Start shift"}</button>
        </form>
      ) : (
        <div className="grid md:grid-cols-2 gap-4">
          <section className="bg-white rounded-xl border border-gray-200 p-5">
            <h2 className="font-semibold text-gray-900">Shift open</h2>
            <p className="text-sm text-gray-500">Since {when(c.openedAt)} · {c.openedBy} · {c.payments} payment{c.payments === 1 ? "" : "s"}</p>
            <table className="w-full text-sm mt-3">
              <tbody className="divide-y">
                <tr><td className="py-1.5">Opening cash</td><td className="py-1.5 text-right">{inr(c.openingCash)}</td></tr>
                {METHODS.map(([k, label]) => (
                  <tr key={k} className={c.totals[k] ? "" : "text-gray-400"}><td className="py-1.5">{label} taken</td><td className="py-1.5 text-right">{inr(c.totals[k] ?? 0)}</td></tr>
                ))}
                <tr className="font-bold"><td className="py-2">Cash that should be in the drawer</td><td className="py-2 text-right">{inr(c.expectedCash)}</td></tr>
              </tbody>
            </table>
            <p className="text-xs text-gray-500 mt-1">Refunds given in cash are already taken out.</p>
          </section>

          {!data.readOnly && <form onSubmit={close} className="bg-white rounded-xl border border-gray-200 p-5">
            <h2 className="font-semibold text-gray-900">Close shift</h2>
            <label className="block text-sm font-medium text-gray-700 mt-3">
              Cash you counted (₹)
              <input type="number" min={0} step="1" className={`${input} mt-1`} value={counted} onChange={(e) => setCounted(e.target.value)} required />
            </label>
            {diff !== null && (
              <p className={`text-sm font-semibold mt-2 ${Math.abs(diff) < 0.5 ? "text-green-700" : "text-red-600"}`}>
                {Math.abs(diff) < 0.5 ? "Matches" : `${diff < 0 ? "Short" : "Extra"} by ${inr(Math.abs(diff))}`}
              </p>
            )}
            <label className="block text-sm font-medium text-gray-700 mt-3">
              Note (optional)
              <input className={`${input} mt-1`} value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} placeholder="e.g. ₹500 given to owner" />
            </label>
            <button disabled={busy} className={`${btnPrimary} mt-3`}>{busy ? "Closing…" : "Close shift"}</button>
          </form>}
        </div>
      )}

      <section className="mt-6">
        <h2 className="font-semibold text-gray-900 mb-2">Past shifts</h2>
        {data.history.length === 0 ? (
          <p className="text-sm text-gray-500">No closed shifts yet.</p>
        ) : (
          <div className="bg-white rounded-xl border border-gray-200 overflow-x-auto">
            <table className="w-full text-sm min-w-[720px]">
              <thead className="bg-gray-50 border-b">
                <tr className="text-left text-xs text-gray-500 uppercase">
                  {["Shift", "By", "Cash", "UPI", "Card", "Should be", "Counted", "Difference"].map((h) => <th key={h} className="px-3 py-2 font-semibold">{h}</th>)}
                </tr>
              </thead>
              <tbody className="divide-y">
                {data.history.map((h) => (
                  <tr key={h.id} className="align-top">
                    <td className="px-3 py-2 whitespace-nowrap">{when(h.openedAt)}<br /><span className="text-xs text-gray-500">to {when(h.closedAt)}</span></td>
                    <td className="px-3 py-2">{h.openedBy}{h.closedBy && h.closedBy !== h.openedBy ? ` → ${h.closedBy}` : ""}</td>
                    <td className="px-3 py-2">{inr(h.totals?.CASH ?? 0)}</td>
                    <td className="px-3 py-2">{inr(h.totals?.UPI ?? 0)}</td>
                    <td className="px-3 py-2">{inr(h.totals?.CARD ?? 0)}</td>
                    <td className="px-3 py-2">{inr(h.expectedCash)}</td>
                    <td className="px-3 py-2">{inr(h.countedCash)}</td>
                    <td className={`px-3 py-2 font-semibold ${Math.abs(h.difference) < 0.5 ? "text-green-700" : "text-red-600"}`}>
                      {Math.abs(h.difference) < 0.5 ? "OK" : `${h.difference < 0 ? "−" : "+"}${inr(Math.abs(h.difference))}`}
                      {h.note && <span className="block text-xs font-normal text-gray-500">{h.note}</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
