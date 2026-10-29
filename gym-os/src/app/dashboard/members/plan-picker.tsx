"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { inr, fmtDate, PAY_METHODS } from "@/lib/gym-shared";
import { api, Field, inputCls } from "../gym-ui";

// Plan chuno + discount + abhi kitna paisa — naya member aur renew dono mein

export interface Plan {
  id: string;
  name: string;
  category: string;
  durationDays: number;
  price: string | number;
  admissionFee: string | number;
  ptSessions: number;
  isActive: boolean;
}

export interface PlanValue {
  planId: string | null;
  planName?: string;
  durationDays?: number;
  price?: number;
  admissionFee?: number;
  ptSessions?: number;
  startDate: string;
  discount: number;
  payAmount: number;
  payMethod: string;
  utr?: string;
  trainerId: string | null;
  note?: string;
}

const today = () => new Date(Date.now() + 5.5 * 3600000).toISOString().slice(0, 10);
const addDays = (key: string, n: number) => new Date(new Date(`${key}T00:00:00Z`).getTime() + n * 86400000).toISOString().slice(0, 10);

export function emptyPlanValue(start?: string): PlanValue {
  return { planId: null, startDate: start || today(), discount: 0, payAmount: 0, payMethod: "CASH", trainerId: null };
}

export function PlanPicker({
  value,
  onChange,
  withAdmission,
  trainers,
}: {
  value: PlanValue;
  onChange: (v: PlanValue) => void;
  withAdmission: boolean;
  trainers: { id: string; name: string }[];
}) {
  const [plans, setPlans] = useState<Plan[] | null>(null);
  const [custom, setCustom] = useState(false);

  useEffect(() => {
    api<Plan[]>("plans").then((p) => setPlans(p.filter((x) => x.isActive))).catch(() => setPlans([]));
  }, []);

  const plan = plans?.find((p) => p.id === value.planId) ?? null;
  const price = custom ? value.price ?? 0 : Number(plan?.price ?? 0);
  const admission = withAdmission ? (custom ? value.admissionFee ?? 0 : value.admissionFee ?? Number(plan?.admissionFee ?? 0)) : 0;
  const total = Math.max(0, price + admission - (value.discount || 0));
  const days = custom ? value.durationDays ?? 30 : plan?.durationDays ?? 0;
  const pt = custom ? value.ptSessions ?? 0 : plan?.ptSessions ?? 0;
  const end = days ? addDays(value.startDate, days - 1) : null;

  // Bahar ke form ko pakka total pata rahe (admission bhi)
  const set = (patch: Partial<PlanValue>) => onChange({ ...value, admissionFee: admission, ...patch });

  const pick = (id: string) => {
    if (id === "__custom") {
      setCustom(true);
      onChange({ ...value, planId: null, planName: "Custom plan", durationDays: 30, price: 0, admissionFee: 0, payAmount: 0 });
      return;
    }
    setCustom(false);
    const p = plans?.find((x) => x.id === id);
    const adm = withAdmission ? Number(p?.admissionFee ?? 0) : 0;
    const t = Number(p?.price ?? 0) + adm - (value.discount || 0);
    onChange({ ...value, planId: id || null, admissionFee: adm, payAmount: Math.max(0, t) });
  };

  const totalInfo = useMemo(() => ({ total }), [total]);

  if (plans && plans.length === 0 && !custom) {
    return (
      <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-sm text-amber-800">
        No plans yet. <Link href="/dashboard/plans" className="font-semibold underline">Add plans</Link> or{" "}
        <button type="button" className="font-semibold underline" onClick={() => pick("__custom")}>use a custom plan</button>.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <Field label="Plan">
        <select className={inputCls} value={custom ? "__custom" : value.planId ?? ""} onChange={(e) => pick(e.target.value)}>
          <option value="">— Choose plan —</option>
          {plans?.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} · {p.category} · {p.durationDays} days · {inr(Number(p.price))}
            </option>
          ))}
          <option value="__custom">Custom plan…</option>
        </select>
      </Field>

      {custom && (
        <div className="grid grid-cols-2 gap-3">
          <Field label="Plan name"><input className={inputCls} value={value.planName ?? ""} onChange={(e) => set({ planName: e.target.value })} /></Field>
          <Field label="Days"><input type="number" className={inputCls} value={value.durationDays ?? 30} onChange={(e) => set({ durationDays: Number(e.target.value) || 1 })} /></Field>
          <Field label="Price ₹"><input type="number" className={inputCls} value={value.price ?? 0} onChange={(e) => set({ price: Number(e.target.value) || 0 })} /></Field>
          <Field label="PT sessions"><input type="number" className={inputCls} value={value.ptSessions ?? 0} onChange={(e) => set({ ptSessions: Number(e.target.value) || 0 })} /></Field>
        </div>
      )}

      {(plan || custom) && (
        <>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Start date"><input type="date" className={inputCls} value={value.startDate} onChange={(e) => set({ startDate: e.target.value })} /></Field>
            <Field label="Ends on"><div className="px-3 py-2 text-sm bg-gray-50 rounded-lg border">{end ? fmtDate(end) : "-"}</div></Field>
            {withAdmission && (
              <Field label="Admission fee ₹"><input type="number" className={inputCls} value={admission} onChange={(e) => onChange({ ...value, admissionFee: Number(e.target.value) || 0 })} /></Field>
            )}
            <Field label="Discount ₹"><input type="number" className={inputCls} value={value.discount || ""} onChange={(e) => set({ discount: Number(e.target.value) || 0 })} /></Field>
          </div>
          {pt > 0 && (
            <Field label={`Trainer (${pt} PT sessions)`}>
              <select className={inputCls} value={value.trainerId ?? ""} onChange={(e) => set({ trainerId: e.target.value || null })}>
                <option value="">— Choose trainer —</option>
                {trainers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            </Field>
          )}
          <div className="bg-gray-50 rounded-lg p-3 text-sm flex justify-between">
            <span>Total {admission > 0 && <span className="text-gray-400">(incl. admission {inr(admission)})</span>}</span>
            <span className="font-bold">{inr(totalInfo.total)}</span>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Paying now ₹" hint={value.payAmount < total ? `Balance ${inr(total - value.payAmount)} will show as due` : undefined}>
              <input type="number" className={inputCls} value={value.payAmount} onChange={(e) => set({ payAmount: Math.min(total, Number(e.target.value) || 0) })} />
            </Field>
            <Field label="Paid by">
              <select className={inputCls} value={value.payMethod} onChange={(e) => set({ payMethod: e.target.value })}>
                {PAY_METHODS.map((m) => <option key={m} value={m}>{m}</option>)}
              </select>
            </Field>
          </div>
          {value.payAmount > 0 && (value.payMethod === "UPI" || value.payMethod === "BANK") && (
            <Field label="UTR / reference no (optional)">
              <input className={inputCls} inputMode="numeric" maxLength={40} value={value.utr ?? ""} onChange={(e) => set({ utr: e.target.value })} />
            </Field>
          )}
          <div className="flex gap-2">
            <button type="button" className="text-xs font-semibold text-[#1E6FD9]" onClick={() => set({ payAmount: total })}>Full {inr(total)}</button>
            <button type="button" className="text-xs font-semibold text-gray-500" onClick={() => set({ payAmount: 0 })}>Pay later</button>
          </div>
        </>
      )}
    </div>
  );
}

// API ko bhejne layak
export function planPayload(v: PlanValue) {
  return {
    planId: v.planId,
    ...(v.planId ? {} : { planName: v.planName, durationDays: v.durationDays, price: v.price, ptSessions: v.ptSessions }),
    admissionFee: v.admissionFee,
    startDate: v.startDate,
    discount: v.discount,
    payAmount: v.payAmount,
    payMethod: v.payMethod,
    utr: v.payAmount > 0 && (v.payMethod === "UPI" || v.payMethod === "BANK") ? v.utr || null : null,
    trainerId: v.trainerId,
  };
}
