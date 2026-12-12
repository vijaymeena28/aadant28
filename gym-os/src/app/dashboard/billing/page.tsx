"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Check, Printer, Trash2, X } from "lucide-react";
import { fmtDate, fmtTime, inr } from "@/lib/gym-shared";
import { confirmDialog } from "@/components/dialogs";
import { usePolling } from "@/lib/use-polling";
import { api, peekApi, btnSoft, Card, inputCls } from "../gym-ui";

// Paisa — QR se aaye UPI (pakka karo), aaj / tareekh ki collection, receipts

interface Payment {
  id: string;
  amount: string;
  method: string;
  kind: string;
  status: string;
  receiptNo: number | null;
  utr: string | null;
  note: string | null;
  productId: string | null;
  qty: number | null;
  createdAt: string;
  member: { id: string; name: string; memberNo: number; phone: string } | null;
}

interface Data {
  payments: Payment[];
  pending: Payment[];
  products: Record<string, string>;
  total: number;
  byMethod: Record<string, number>;
}

const today = () => new Date(Date.now() + 5.5 * 3600000).toISOString().slice(0, 10);

export default function BillingPage() {
  const [from, setFrom] = useState(today());
  const [to, setTo] = useState(today());
  const [d, setD] = useState<Data | null>(() => peekApi<Data>(`payments?from=${today()}&to=${today()}`));

  const load = useCallback(() => {
    api<Data>(`payments?from=${from}&to=${to}`).then(setD).catch((e) => toast.error(e.message));
  }, [from, to]);
  useEffect(load, [load]);
  usePolling(load, 30000);

  const handle = async (id: string, action: "confirm" | "reject" | "delete") => {
    const msg = action === "confirm" ? "Did you check this money in your bank / UPI app?" : action === "reject" ? "Mark as NOT received?" : "Delete this payment? (Owner only — the plan due will go back up)";
    if (!(await confirmDialog(msg, { danger: action !== "confirm" }))) return;
    try {
      await api("payments", { method: "PATCH", json: { id, action } });
      toast.success(action === "confirm" ? "Payment confirmed" : action === "reject" ? "Marked not received" : "Deleted");
      load();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const label = (p: Payment) => (p.kind === "PRODUCT" ? `${d?.products[p.productId ?? ""] ?? "Product"}${p.qty && p.qty > 1 ? ` × ${p.qty}` : ""}` : p.kind === "OTHER" ? p.note || "Other" : "Membership");

  return (
    <div className="max-w-5xl">
      <h1 className="text-2xl font-bold text-gray-900 mb-4">Billing & dues</h1>

      {d && d.pending.length > 0 && (
        <Card className="mb-4 border-red-200" title={<span className="text-red-700">UPI payments to confirm ({d.pending.length})</span>}>
          <p className="text-xs text-gray-500 mb-2">Members paid from their QR. Check your bank / UPI app, then confirm. Only owner / manager can confirm.</p>
          {d.pending.map((p) => (
            <div key={p.id} className="flex flex-wrap items-center gap-2 py-2 border-b last:border-0">
              <div className="flex-1 min-w-[180px]">
                <p className="text-sm font-semibold">{inr(Number(p.amount))} · {p.member ? <Link href={`/dashboard/members/${p.member.id}`} className="text-[#1E6FD9]">{p.member.name} #{p.member.memberNo}</Link> : "-"}</p>
                <p className="text-xs text-gray-500">
                  {fmtDate(p.createdAt)} {fmtTime(p.createdAt)} · UTR {p.utr || "not given"}
                  {p.note?.startsWith("RENEW:") ? " · Renewal (plan will be added on confirm)" : ""}
                </p>
              </div>
              <button className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-sm font-semibold" onClick={() => handle(p.id, "confirm")}><Check className="w-4 h-4" />Received</button>
              <button className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-red-50 text-red-600 text-sm font-semibold" onClick={() => handle(p.id, "reject")}><X className="w-4 h-4" />Not received</button>
            </div>
          ))}
        </Card>
      )}

      <div className="flex flex-wrap items-end gap-2 mb-3">
        <label className="text-xs text-gray-500">From<input type="date" className={inputCls} value={from} onChange={(e) => setFrom(e.target.value)} /></label>
        <label className="text-xs text-gray-500">To<input type="date" className={inputCls} value={to} onChange={(e) => setTo(e.target.value)} /></label>
        <button className={btnSoft} onClick={() => { setFrom(today()); setTo(today()); }}>Today</button>
        <button className={btnSoft} onClick={() => { setFrom(`${today().slice(0, 7)}-01`); setTo(today()); }}>This month</button>
        <Link href="/dashboard/members?tab=dues" className={btnSoft}>Members with dues →</Link>
      </div>

      {d && (
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 mb-4">
          <div className="bg-white rounded-xl border p-3"><p className="text-xs text-gray-500">Total</p><p className="text-xl font-bold">{inr(d.total)}</p></div>
          {["CASH", "UPI", "CARD", "BANK"].map((m) => (
            <div key={m} className="bg-white rounded-xl border p-3"><p className="text-xs text-gray-500">{m}</p><p className="text-lg font-semibold">{inr(d.byMethod[m] ?? 0)}</p></div>
          ))}
        </div>
      )}

      <Card title={`Payments (${d?.payments.length ?? 0})`}>
        {d?.payments.length === 0 && <p className="text-sm text-gray-400 py-3">No payments in these dates</p>}
        {d?.payments.map((p) => (
          <div key={p.id} className="flex items-center gap-2 py-2 border-b last:border-0">
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold">
                {inr(Number(p.amount))} <span className="text-xs text-gray-400">{p.method}</span> · {label(p)}
              </p>
              <p className="text-xs text-gray-500 truncate">
                #{p.receiptNo} · {fmtDate(p.createdAt)} {fmtTime(p.createdAt)}
                {p.member && <> · <Link href={`/dashboard/members/${p.member.id}`} className="text-[#1E6FD9]">{p.member.name}</Link></>}
              </p>
            </div>
            <a href={`/gym/print/receipt/${p.id}`} target="_blank" className="p-1.5 text-gray-500" title="Receipt"><Printer className="w-4 h-4" /></a>
            <button className="p-1.5 text-red-400" title="Delete" onClick={() => handle(p.id, "delete")}><Trash2 className="w-4 h-4" /></button>
          </div>
        ))}
      </Card>
    </div>
  );
}
