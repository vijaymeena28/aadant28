"use client";

import { confirmDialog } from "@/components/dialogs";
import { useCallback, useEffect, useState } from "react";
import QRCode from "qrcode";
import { api, input, monthLabel, printSalarySlip, rupees, STATUS_INFO } from "./shared";
import { Check, X } from "lucide-react";

interface SalaryRow {
  staffId: string;
  name: string;
  designation: string;
  upiId: string | null;
  salaryType: string;
  salaryAmount: number;
  ordersHandled: number | null;
  counts: Record<string, number>;
  markedDays: number;
  payableDays: number;
  earned: number;
  bonus: number;
  advance: number;
  deduction: number;
  net: number;
  adjustments: { id: string; type: string; amount: number; note: string | null }[];
  payment: { id: string; net: number; method: string; paidAt: string } | null;
}

function shiftMonth(m: string, n: number) {
  const [y, mo] = m.split("-").map(Number);
  const d = new Date(y, mo - 1 + n, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

// Mahine ki salary — hazri se apne aap hisaab, advance/bonus, paid mark, slip
export function SalaryTab({ currentMonth }: { currentMonth: string }) {
  const [month, setMonth] = useState(currentMonth);
  const [rows, setRows] = useState<SalaryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState<{ row: SalaryRow; mode: "adjust" | "pay" } | null>(null);
  const [f, setF] = useState({ type: "ADVANCE", amount: "", note: "", method: "CASH", utr: "" });
  const [upiQr, setUpiQr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const d = await api(`/billiard/api/hr/salary?month=${month}`);
    if (d.success) setRows(d.data);
    setLoading(false);
  }, [month]);

  useEffect(() => {
    load();
  }, [load]);

  const submit = async () => {
    if (!open) return;
    setBusy(true);
    const d =
      open.mode === "adjust"
        ? await api("/billiard/api/hr/salary", "POST", { action: "adjust", staffId: open.row.staffId, month, type: f.type, amount: parseFloat(f.amount) || 0, note: f.note || undefined })
        : await api("/billiard/api/hr/salary", "POST", { action: "pay", staffId: open.row.staffId, month, method: f.method, note: f.note || undefined, utr: f.method === "UPI" && f.utr.trim() ? f.utr.trim() : undefined });
    setBusy(false);
    if (d.success) {
      setOpen(null);
      load();
      if (open.mode === "pay" && d.data?.paymentId && (await confirmDialog("Salary marked as paid. Print the salary slip now?"))) printSalarySlip(d.data.paymentId);
    }
  };

  const removeAdj = async (id: string) => {
    if (!(await confirmDialog("Remove this entry?"))) return;
    const d = await api("/billiard/api/hr/salary", "POST", { action: "removeAdjustment", adjustmentId: id });
    if (d.success) load();
  };

  // Staff ki UPI pe salary — phone pe UPI app khulta hai, laptop pe QR scan karo
  const upiLink = (r: SalaryRow) =>
    r.upiId
      ? `upi://pay?pa=${encodeURIComponent(r.upiId)}&pn=${encodeURIComponent(r.name)}&am=${r.net.toFixed(2)}&cu=INR&tn=${encodeURIComponent(`Salary ${monthLabel(month)}`)}`
      : null;
  const payOpen = open?.mode === "pay" && f.method === "UPI" ? open.row : null;
  const payLink = payOpen ? upiLink(payOpen) : null;
  useEffect(() => {
    setUpiQr(null);
    if (payLink) QRCode.toDataURL(payLink, { width: 240, margin: 1 }).then(setUpiQr).catch(() => {});
  }, [payLink]);

  const totalNet = rows.reduce((s, r) => s + (r.payment ? r.payment.net : r.net), 0);
  const unpaid = rows.filter((r) => !r.payment && r.net > 0);

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2 mb-4">
        <button onClick={() => setMonth(shiftMonth(month, -1))} className="px-3 py-1.5 bg-white border rounded-lg text-sm">←</button>
        <p className="font-semibold text-gray-900 w-40 text-center">{monthLabel(month)}</p>
        <button onClick={() => setMonth(shiftMonth(month, 1))} disabled={month >= currentMonth} className="px-3 py-1.5 bg-white border rounded-lg text-sm disabled:opacity-40">→</button>
        <span className="ml-auto text-sm text-gray-600">
          Total {rupees(totalNet)} · <b>{unpaid.length}</b> unpaid
        </span>
      </div>

      {loading ? (
        <p className="text-gray-500 py-10 text-center">Calculating salaries...</p>
      ) : rows.length === 0 ? (
        <div className="bg-white rounded-xl border p-10 text-center text-gray-500">No staff for this month.</div>
      ) : (
        <div className="space-y-3">
          {rows.map((r) => (
            <div key={r.staffId} className="bg-white rounded-xl border p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-semibold text-gray-900">{r.name} <span className="text-xs font-normal text-gray-500">· {r.designation}</span></p>
                  <p className="text-xs text-gray-500">
                    {r.salaryAmount > 0 ? `${rupees(r.salaryAmount)} / ${r.salaryType === "DAILY" ? "day" : "month"}` : "Salary not set"}
                    {r.ordersHandled !== null && ` · ${r.ordersHandled} order updates`}
                  </p>
                  <div className="flex flex-wrap gap-1 mt-1.5">
                    {Object.entries(r.counts).filter(([, n]) => n > 0).map(([s, n]) => (
                      <span key={s} className={`text-[11px] px-1.5 py-0.5 rounded ${STATUS_INFO[s].color}`}>{STATUS_INFO[s].label} {n}</span>
                    ))}
                    {r.markedDays === 0 && <span className="text-[11px] text-amber-600">No attendance marked</span>}
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-xs text-gray-500">{r.payableDays} paid days · earned {rupees(r.earned)}</p>
                  {(r.bonus > 0 || r.advance > 0 || r.deduction > 0) && (
                    <p className="text-xs text-gray-500">
                      {r.bonus > 0 && `+${rupees(r.bonus)} bonus `}
                      {r.advance > 0 && `−${rupees(r.advance)} advance `}
                      {r.deduction > 0 && `−${rupees(r.deduction)} deduction`}
                    </p>
                  )}
                  <p className="text-xl font-bold text-gray-900">{rupees(r.payment ? r.payment.net : r.net)}</p>
                  {r.payment ? (
                    <p className="text-xs font-semibold text-emerald-600">
                      <Check className="w-4 h-4" aria-hidden="true" /> Paid ({r.payment.method}) · <button onClick={() => printSalarySlip(r.payment!.id)} className="underline">Slip</button>
                    </p>
                  ) : (
                    <div className="flex gap-2 justify-end mt-1">
                      <button onClick={() => { setOpen({ row: r, mode: "adjust" }); setF({ type: "ADVANCE", amount: "", note: "", method: "CASH", utr: "" }); }} className="px-2.5 py-1.5 rounded-lg bg-gray-100 text-xs">
                        + Advance / Bonus
                      </button>
                      <button onClick={() => { setOpen({ row: r, mode: "pay" }); setF({ type: "ADVANCE", amount: "", note: "", method: r.upiId ? "UPI" : "CASH", utr: "" }); }} disabled={r.net <= 0} className="px-2.5 py-1.5 rounded-lg bg-emerald-600 disabled:bg-gray-300 text-white text-xs font-semibold">
                        Mark paid
                      </button>
                    </div>
                  )}
                </div>
              </div>
              {r.adjustments.length > 0 && (
                <div className="mt-2 pt-2 border-t flex flex-wrap gap-2 text-xs">
                  {r.adjustments.map((a) => (
                    <span key={a.id} className="bg-gray-50 border rounded-md px-2 py-0.5">
                      {a.type === "BONUS" ? "+" : "−"}{rupees(a.amount)} {a.type.toLowerCase()}{a.note ? ` (${a.note})` : ""}
                      {!r.payment && <button onClick={() => removeAdj(a.id)} className="ml-1 text-red-500"><X className="w-4 h-4" aria-hidden="true" /> </button>}
                    </span>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {open && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-end sm:items-center justify-center sm:p-4">
          <div className="bg-white rounded-t-2xl sm:rounded-2xl p-5 sm:p-6 max-w-sm w-full max-h-[90vh] overflow-y-auto">
            <h2 className="text-lg font-bold text-gray-900 mb-1">{open.mode === "adjust" ? "Advance / Bonus / Deduction" : "Mark salary paid"}</h2>
            <p className="text-sm text-gray-500 mb-4">{open.row.name} · {monthLabel(month)}</p>
            {open.mode === "adjust" ? (
              <div className="space-y-3">
                <div className="flex gap-2">
                  {[["ADVANCE", "Advance"], ["BONUS", "Bonus"], ["DEDUCTION", "Deduction"]].map(([k, l]) => (
                    <button key={k} onClick={() => setF({ ...f, type: k })} className={`flex-1 py-2 rounded-lg border text-sm ${f.type === k ? "bg-[#1E6FD9] text-white border-[#1E6FD9]" : ""}`}>{l}</button>
                  ))}
                </div>
                <input type="number" min={1} value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} placeholder="Amount (₹)" className={input} autoFocus />
                <input value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} placeholder="Note (optional)" className={input} />
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-2xl font-bold text-gray-900">{rupees(open.row.net)}</p>
                <div className="flex gap-2">
                  {["CASH", "UPI", "BANK"].map((m) => (
                    <button key={m} onClick={() => setF({ ...f, method: m })} className={`flex-1 py-2 rounded-lg border text-sm ${f.method === m ? "bg-[#1E6FD9] text-white border-[#1E6FD9]" : ""}`}>{m}</button>
                  ))}
                </div>
                {f.method === "UPI" && (payLink ? (
                  <div className="bg-[#F6FAFF] border rounded-xl p-3 text-center">
                    <p className="text-xs text-gray-500">Pay to <b className="text-gray-800">{open.row.upiId}</b></p>
                    <a href={payLink} className="mt-2 flex items-center justify-center w-full py-2.5 rounded-lg bg-emerald-600 text-white font-semibold">Pay {rupees(open.row.net)} in UPI app</a>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {upiQr && <img src={upiQr} alt="UPI QR" className="w-40 h-40 mx-auto mt-3" />}
                    <p className="text-[11px] text-gray-500 mt-1">On a laptop, scan this QR with your phone. Then type the UTR below and save.</p>
                  </div>
                ) : (
                  <p className="text-sm text-amber-700 bg-amber-50 rounded-lg p-3">No UPI ID saved for {open.row.name}. Add it in the Staff tab (Edit) to pay from here.</p>
                ))}
                {f.method === "UPI" && <input value={f.utr} onChange={(e) => setF({ ...f, utr: e.target.value })} placeholder="UTR / reference no (optional)" inputMode="numeric" maxLength={40} className={input} />}
                <input value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} placeholder="Note (optional)" className={input} />
                <p className="text-xs text-gray-500">After marking paid, this month&apos;s salary is locked and a slip is saved.</p>
              </div>
            )}
            <div className="flex gap-2 mt-5">
              <button onClick={submit} disabled={busy} className="flex-1 py-2.5 bg-[#1E6FD9] disabled:bg-[#9CC4F0] text-white font-semibold rounded-lg">{busy ? "Saving..." : "Save"}</button>
              <button onClick={() => setOpen(null)} className="px-4 py-2.5 bg-gray-100 rounded-lg">Cancel</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
