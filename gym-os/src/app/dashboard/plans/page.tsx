"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Pencil, Trash2 } from "lucide-react";
import { inr } from "@/lib/gym-shared";
import { confirmDialog } from "@/components/dialogs";
import { api, peekApi, btnPrimary, btnSoft, Field, inputCls, Modal } from "../gym-ui";

interface Plan {
  id: string;
  name: string;
  category: string;
  durationDays: number;
  price: string;
  admissionFee: string;
  ptSessions: number;
  maxFreezeDays: number;
  isActive: boolean;
}

type Form = Omit<Plan, "id" | "price" | "admissionFee"> & { id?: string; price: number; admissionFee: number };

const CATEGORIES = ["Gym", "Gym + Cardio", "Cardio", "Personal Training", "Zumba", "Yoga", "CrossFit", "Swimming", "Other"];

// Ek click mein aam plans
const QUICK: Form[] = [
  { name: "Monthly", category: "Gym", durationDays: 30, price: 1000, admissionFee: 500, ptSessions: 0, maxFreezeDays: 0, isActive: true },
  { name: "Quarterly", category: "Gym", durationDays: 90, price: 2700, admissionFee: 500, ptSessions: 0, maxFreezeDays: 10, isActive: true },
  { name: "Half-yearly", category: "Gym", durationDays: 180, price: 5000, admissionFee: 0, ptSessions: 0, maxFreezeDays: 20, isActive: true },
  { name: "Yearly", category: "Gym", durationDays: 365, price: 9000, admissionFee: 0, ptSessions: 0, maxFreezeDays: 30, isActive: true },
  { name: "PT Monthly (12 sessions)", category: "Personal Training", durationDays: 30, price: 5000, admissionFee: 0, ptSessions: 12, maxFreezeDays: 0, isActive: true },
];

const blank = (): Form => ({ name: "", category: "Gym", durationDays: 30, price: 0, admissionFee: 0, ptSessions: 0, maxFreezeDays: 0, isActive: true });

export default function PlansPage() {
  const [plans, setPlans] = useState<Plan[] | null>(() => peekApi<Plan[]>("plans"));
  const [form, setForm] = useState<Form | null>(null);

  const load = useCallback(() => {
    api<Plan[]>("plans").then(setPlans).catch((e) => toast.error(e.message));
  }, []);
  useEffect(load, [load]);

  const save = async (f: Form) => {
    try {
      if (f.id) await api("plans", { method: "PATCH", json: f });
      else await api("plans", { method: "POST", json: f });
      toast.success("Plan saved");
      setForm(null);
      load();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  return (
    <div className="max-w-4xl">
      <div className="flex items-center justify-between gap-2 mb-4">
        <h1 className="text-2xl font-bold text-gray-900">Plans</h1>
        <button className={btnPrimary} onClick={() => setForm(blank())}>+ New plan</button>
      </div>

      {plans && plans.length === 0 && (
        <div className="bg-white rounded-xl border p-5 mb-4">
          <p className="font-semibold mb-2">Quick start — add common plans (you can edit prices)</p>
          <div className="flex flex-wrap gap-2">
            {QUICK.map((q) => <button key={q.name} className={btnSoft} onClick={() => setForm({ ...q })}>{q.name}</button>)}
          </div>
        </div>
      )}

      <div className="grid sm:grid-cols-2 gap-3">
        {plans?.map((p) => (
          <div key={p.id} className={`bg-white rounded-xl border p-4 ${p.isActive ? "" : "opacity-60"}`}>
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-bold text-gray-900">{p.name}</p>
                <p className="text-xs text-gray-500">{p.category} · {p.durationDays} days{p.ptSessions ? ` · ${p.ptSessions} PT sessions` : ""}{p.maxFreezeDays ? ` · freeze up to ${p.maxFreezeDays}d` : ""}</p>
              </div>
              <div className="flex gap-1">
                <button className="p-1.5 text-gray-500" onClick={() => setForm({ ...p, price: Number(p.price), admissionFee: Number(p.admissionFee) })} aria-label="Edit"><Pencil className="w-4 h-4" /></button>
                <button className="p-1.5 text-red-500" aria-label="Delete" onClick={async () => {
                  if (!(await confirmDialog(`Delete plan "${p.name}"? Members who already have it are not affected.`))) return;
                  await api(`plans?id=${p.id}`, { method: "DELETE" }).catch(() => {});
                  load();
                }}><Trash2 className="w-4 h-4" /></button>
              </div>
            </div>
            <p className="text-2xl font-bold mt-2">{inr(Number(p.price))}</p>
            {Number(p.admissionFee) > 0 && <p className="text-xs text-gray-500">+ {inr(Number(p.admissionFee))} admission (new members)</p>}
            {!p.isActive && <p className="text-xs font-semibold text-gray-500 mt-1">Hidden</p>}
          </div>
        ))}
      </div>

      <Modal open={!!form} onClose={() => setForm(null)} title={form?.id ? "Edit plan" : "New plan"}>
        {form && (
          <div className="space-y-3">
            <Field label="Plan name"><input className={inputCls} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Quarterly" /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Type">
                <select className={inputCls} value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                  {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
                </select>
              </Field>
              <Field label="Days" hint="30 = month, 90 = 3 months, 365 = year">
                <input type="number" className={inputCls} value={form.durationDays} onChange={(e) => setForm({ ...form, durationDays: Number(e.target.value) || 1 })} />
              </Field>
              <Field label="Price ₹"><input type="number" className={inputCls} value={form.price} onChange={(e) => setForm({ ...form, price: Number(e.target.value) || 0 })} /></Field>
              <Field label="Admission fee ₹" hint="Only for new members"><input type="number" className={inputCls} value={form.admissionFee} onChange={(e) => setForm({ ...form, admissionFee: Number(e.target.value) || 0 })} /></Field>
              <Field label="PT sessions" hint="0 = no personal training"><input type="number" className={inputCls} value={form.ptSessions} onChange={(e) => setForm({ ...form, ptSessions: Number(e.target.value) || 0 })} /></Field>
              <Field label="Max freeze days"><input type="number" className={inputCls} value={form.maxFreezeDays} onChange={(e) => setForm({ ...form, maxFreezeDays: Number(e.target.value) || 0 })} /></Field>
            </div>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} />Show this plan (members can renew with it)</label>
            <button disabled={!form.name.trim()} className={`${btnPrimary} w-full`} onClick={() => save(form)}>Save plan</button>
          </div>
        )}
      </Modal>
    </div>
  );
}
