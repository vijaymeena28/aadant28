"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Trash2 } from "lucide-react";
import { fmtDate, inr, PAY_METHODS } from "@/lib/gym-shared";
import { confirmDialog } from "@/components/dialogs";
import { api, peekApi, btnPrimary, Card, Field, inputCls } from "../gym-ui";

interface Row {
  id: string;
  category: string;
  amount: string;
  method: string;
  note: string | null;
  date: string;
}

const CATEGORIES = ["Rent", "Electricity", "Salary", "Equipment repair", "New equipment", "Supplements stock", "Cleaning", "Marketing", "Water", "Internet", "Other"];
const today = () => new Date(Date.now() + 5.5 * 3600000).toISOString().slice(0, 10);

export default function ExpensesPage() {
  const [from, setFrom] = useState(`${today().slice(0, 7)}-01`);
  const [to, setTo] = useState(today());
  const [rows, setRows] = useState<Row[] | null>(() => peekApi<{ rows: Row[] }>(`expenses?from=${today().slice(0, 7)}-01&to=${today()}`)?.rows ?? null);
  const [f, setF] = useState({ category: "Rent", amount: "", method: "CASH", note: "", date: today() });

  const load = useCallback(() => {
    api<{ rows: Row[] }>(`expenses?from=${from}&to=${to}`).then((d) => setRows(d.rows)).catch((e) => toast.error(e.message));
  }, [from, to]);
  useEffect(load, [load]);

  const total = rows?.reduce((s, r) => s + Number(r.amount), 0) ?? 0;
  const byCat: Record<string, number> = {};
  rows?.forEach((r) => (byCat[r.category] = (byCat[r.category] ?? 0) + Number(r.amount)));

  return (
    <div className="max-w-4xl">
      <h1 className="text-2xl font-bold text-gray-900 mb-4">Expenses</h1>
      <Card title="Add expense" className="mb-4">
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 items-end">
          <Field label="Category">
            <select className={inputCls} value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select>
          </Field>
          <Field label="Amount ₹"><input type="number" className={inputCls} value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /></Field>
          <Field label="Paid by">
            <select className={inputCls} value={f.method} onChange={(e) => setF({ ...f, method: e.target.value })}>{PAY_METHODS.map((m) => <option key={m}>{m}</option>)}</select>
          </Field>
          <Field label="Date"><input type="date" className={inputCls} value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
          <Field label="Note"><input className={inputCls} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></Field>
        </div>
        <button className={`${btnPrimary} mt-3`} onClick={async () => {
          if (!(Number(f.amount) > 0)) return toast.error("Enter the amount");
          try {
            await api("expenses", { method: "POST", json: { ...f, amount: Number(f.amount), note: f.note || null } });
            toast.success("Expense added");
            setF({ ...f, amount: "", note: "" });
            load();
          } catch (e) {
            toast.error((e as Error).message);
          }
        }}>Add</button>
      </Card>

      <div className="flex flex-wrap items-end gap-2 mb-3">
        <label className="text-xs text-gray-500">From<input type="date" className={inputCls} value={from} onChange={(e) => setFrom(e.target.value)} /></label>
        <label className="text-xs text-gray-500">To<input type="date" className={inputCls} value={to} onChange={(e) => setTo(e.target.value)} /></label>
        <p className="text-sm ml-auto">Total <b className="text-lg">{inr(total)}</b></p>
      </div>

      {Object.keys(byCat).length > 0 && (
        <div className="flex flex-wrap gap-2 mb-3">
          {Object.entries(byCat).sort((a, b) => b[1] - a[1]).map(([c, v]) => (
            <span key={c} className="text-xs bg-rose-50 text-rose-700 rounded-full px-2.5 py-1 font-semibold">{c}: {inr(v)}</span>
          ))}
        </div>
      )}

      <Card>
        {rows?.length === 0 && <p className="text-sm text-gray-400 pt-4">No expenses in these dates</p>}
        {rows?.map((r) => (
          <div key={r.id} className="flex items-center gap-2 py-2 border-b last:border-0 first:pt-4">
            <div className="flex-1">
              <p className="text-sm font-semibold">{r.category} · {inr(Number(r.amount))}</p>
              <p className="text-xs text-gray-500">{fmtDate(r.date)} · {r.method}{r.note ? ` · ${r.note}` : ""}</p>
            </div>
            <button className="p-1.5 text-red-400" onClick={async () => {
              if (!(await confirmDialog("Delete this expense?"))) return;
              await api(`expenses?id=${r.id}`, { method: "DELETE" }).catch(() => {});
              load();
            }}><Trash2 className="w-4 h-4" /></button>
          </div>
        ))}
      </Card>
    </div>
  );
}
