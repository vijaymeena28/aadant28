"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Download } from "lucide-react";
import { fmtDate, inr } from "@/lib/gym-shared";
import { api, peekApi, btnPrimary, btnSoft, Card, inputCls } from "../gym-ui";

interface NV {
  name: string;
  value: number;
}

interface Report {
  from: string;
  to: string;
  collection: number;
  expenseTotal: number;
  profit: number;
  byMethod: NV[];
  byKind: NV[];
  byPlan: NV[];
  byTrainer: NV[];
  expensesByCategory: NV[];
  daily: NV[];
  joined: number;
  left: number;
  renewals: number;
  salesValue: number;
  inquiries: { total: number; joined: number; lost: number; rate: number };
  ptSessions: NV[];
}

const today = () => new Date(Date.now() + 5.5 * 3600000).toISOString().slice(0, 10);
const shift = (key: string, months: number) => {
  const d = new Date(`${key.slice(0, 7)}-01T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + months);
  return d.toISOString().slice(0, 10);
};

function Bars({ rows, money = true }: { rows: NV[]; money?: boolean }) {
  if (rows.length === 0) return <p className="text-sm text-gray-400">No data</p>;
  const max = Math.max(...rows.map((r) => r.value), 1);
  return (
    <div className="space-y-1.5">
      {rows.map((r) => (
        <div key={r.name}>
          <div className="flex justify-between text-sm"><span className="truncate">{r.name}</span><b>{money ? inr(r.value) : r.value}</b></div>
          <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden"><div className="h-full bg-[#1E6FD9]" style={{ width: `${(r.value / max) * 100}%` }} /></div>
        </div>
      ))}
    </div>
  );
}

export default function ReportsPage() {
  const [from, setFrom] = useState(`${today().slice(0, 7)}-01`);
  const [to, setTo] = useState(today());
  const [r, setR] = useState<Report | null>(() => peekApi<Report>(`reports?from=${today().slice(0, 7)}-01&to=${today()}`));

  const load = useCallback(() => {
    api<Report>(`reports?from=${from}&to=${to}`).then(setR).catch((e) => toast.error(e.message));
  }, [from, to]);
  useEffect(load, [load]);

  const max = Math.max(1, ...(r?.daily.map((d) => d.value) ?? []));

  return (
    <div className="max-w-5xl">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <h1 className="text-2xl font-bold text-gray-900">Reports</h1>
        <a href={`/gym/api/gym/reports?from=${from}&to=${to}&export=xlsx`} className={btnPrimary}><Download className="w-4 h-4" />Excel</a>
      </div>
      <div className="flex flex-wrap items-end gap-2 mb-4">
        <label className="text-xs text-gray-500">From<input type="date" className={inputCls} value={from} onChange={(e) => setFrom(e.target.value)} /></label>
        <label className="text-xs text-gray-500">To<input type="date" className={inputCls} value={to} onChange={(e) => setTo(e.target.value)} /></label>
        <button className={btnSoft} onClick={() => { setFrom(`${today().slice(0, 7)}-01`); setTo(today()); }}>This month</button>
        <button className={btnSoft} onClick={() => { const s = shift(today(), -1); setFrom(s); setTo(new Date(new Date(`${shift(today(), 0)}T00:00:00Z`).getTime() - 86400000).toISOString().slice(0, 10)); }}>Last month</button>
        <button className={btnSoft} onClick={() => { setFrom(`${today().slice(0, 4)}-01-01`); setTo(today()); }}>This year</button>
      </div>

      {r && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
            <div className="bg-white border rounded-xl p-4"><p className="text-xs text-gray-500">Collection</p><p className="text-2xl font-bold text-emerald-700">{inr(r.collection)}</p></div>
            <div className="bg-white border rounded-xl p-4"><p className="text-xs text-gray-500">Expenses</p><p className="text-2xl font-bold text-rose-600">{inr(r.expenseTotal)}</p></div>
            <div className="bg-white border rounded-xl p-4"><p className="text-xs text-gray-500">Profit</p><p className={`text-2xl font-bold ${r.profit >= 0 ? "text-gray-900" : "text-red-600"}`}>{inr(r.profit)}</p></div>
            <div className="bg-white border rounded-xl p-4"><p className="text-xs text-gray-500">Members</p><p className="text-lg font-bold">+{r.joined} joined · −{r.left} left</p><p className="text-[11px] text-gray-400">{r.renewals} plans sold · {inr(r.salesValue)}</p></div>
          </div>

          <Card title="Daily collection" className="mb-4">
            {r.daily.length === 0 ? <p className="text-sm text-gray-400">No payments</p> : (
              <div className="flex items-end gap-1 h-36 overflow-x-auto">
                {r.daily.map((d) => (
                  <div key={d.name} className="flex flex-col items-center justify-end h-full min-w-[18px] flex-1" title={`${fmtDate(d.name)}: ${inr(d.value)}`}>
                    <div className="w-full bg-emerald-400 rounded-t" style={{ height: `${(d.value / max) * 100}%` }} />
                    <span className="text-[9px] text-gray-400">{d.name.slice(8)}</span>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <div className="grid md:grid-cols-2 gap-4">
            <Card title="Plan-wise collection"><Bars rows={r.byPlan} /></Card>
            <Card title="Payment method"><Bars rows={r.byMethod} /></Card>
            <Card title="Expenses by category"><Bars rows={r.expensesByCategory} /></Card>
            <Card title="Income type"><Bars rows={r.byKind.map((k) => ({ ...k, name: k.name === "PRODUCT" ? "Shop" : k.name === "OTHER" ? "Other" : "Membership" }))} /></Card>
            <Card title="Trainer PT income"><Bars rows={r.byTrainer} /></Card>
            <Card title="PT sessions taken (by)"><Bars rows={r.ptSessions} money={false} /></Card>
            <Card title="Inquiry conversion">
              <p className="text-3xl font-bold">{r.inquiries.rate}%</p>
              <p className="text-sm text-gray-500">{r.inquiries.joined} joined of {r.inquiries.total} inquiries · {r.inquiries.lost} not interested</p>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
