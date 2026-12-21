"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowLeft, Copy, KeyRound, Power, Trash2 } from "lucide-react";
import { confirmDialog } from "@/components/dialogs";
import { ClientsList, CommissionList, PayoutList, TotalsCards, card, fmtDate, inr, sectionTitle, type SalesReport } from "@/components/sales/report-view";
import { isPartnerType, partnerLabel } from "@/lib/sales-types";
import { AgentForm, EMPTY_AGENT, LoginDetails, agentPayload, type AgentFormValue } from "../agent-form";

type Detail = SalesReport & { plans: { id: string; label: string }[] };

const input = "w-full h-10 px-3 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#1E6FD9]";
const label = "grid gap-1 text-sm font-medium text-gray-700";
const btn = "h-10 px-4 rounded-lg bg-[#1E6FD9] hover:bg-[#1558B0] disabled:opacity-60 text-white text-sm font-semibold";
const todayIst = () => new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10);

const toForm = (a: SalesReport["agent"]): AgentFormValue => ({
  ...EMPTY_AGENT,
  name: a.name,
  email: a.email,
  phone: a.phone ?? "",
  type: isPartnerType(a.type) ? a.type : "SALES_PARTNER",
  firstPercent: String(a.firstPercent),
  renewPercent: String(a.renewPercent),
  monthlyMonths: String(a.monthlyMonths),
  yearlyPayments: String(a.yearlyPayments),
  city: a.city ?? "",
  address: a.address ?? "",
  pan: a.pan ?? "",
  bankName: a.bankName ?? "",
  bankAccount: a.bankAccount ?? "",
  bankIfsc: a.bankIfsc ?? "",
  upiId: a.upiId ?? "",
  note: a.note ?? "",
});

// Ek sales person — details / deal badlo, code, clients, commission, payment
export default function AdminSalesPerson() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [d, setD] = useState<Detail | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [form, setForm] = useState<AgentFormValue>(EMPTY_AGENT);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState("");
  const [newPassword, setNewPassword] = useState<string | null>(null);
  const [code, setCode] = useState({ planId: "", days: "30", maxUses: "", validForDays: "", note: "" });
  const [payout, setPayout] = useState({ amount: "", paidOn: todayIst(), method: "UPI", reference: "", note: "" });
  const [adj, setAdj] = useState({ amount: "", date: todayIst(), note: "" });

  const load = useCallback(
    async (resetForm = false) => {
      try {
        const r = await fetch(`/api/admin/sales/${id}`, { cache: "no-store" });
        const j = await r.json();
        if (!j.success) {
          if (r.status === 404) setNotFound(true);
          else toast.error(j.error);
          return;
        }
        setD(j.data);
        if (resetForm) setForm(toForm(j.data.agent));
        setCode((c) => (c.planId ? c : { ...c, planId: j.data.plans[0]?.id ?? "" }));
      } catch {
        toast.error("Could not load");
      }
    },
    [id]
  );
  useEffect(() => {
    load(true);
  }, [load]);

  const act = async (body: Record<string, unknown>) => {
    setBusy(true);
    try {
      const j = await (await fetch(`/api/admin/sales/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })).json();
      if (!j.success) {
        toast.error(j.error || "Could not save");
        return null;
      }
      toast.success(j.data.message);
      // Delete ho gaya — ye page ab nahi hai
      if (!j.data.deleted) await load();
      return j.data as { message: string; password?: string; code?: string; deleted?: boolean };
    } catch {
      toast.error("Network problem — please try again");
      return null;
    } finally {
      setBusy(false);
    }
  };

  if (notFound) return <p className="text-gray-500">Sales person not found. <Link href="/admin/sales" className="text-[#1558B0] underline">Back</Link></p>;
  if (!d) return <div className="h-64 rounded-xl bg-white border animate-pulse" />;
  const a = d.agent;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError("");
    setBusy(true);
    try {
      const j = await (
        await fetch(`/api/admin/sales/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "update", ...agentPayload(form) }) })
      ).json();
      if (!j.success) return setFormError(j.error || "Could not save");
      toast.success("Saved");
      await load(true);
    } catch {
      setFormError("Network problem — please try again");
    } finally {
      setBusy(false);
    }
  };

  const resetPassword = async () => {
    if (!(await confirmDialog(`Make a new password for ${a.name}? The old password stops working.`))) return;
    const r = await act({ action: "resetPassword" });
    if (r?.password) setNewPassword(r.password);
  };
  const toggleActive = async () => {
    const msg = a.isActive
      ? a.sharedLogin
        ? `Turn off ${a.name}'s sales account? The sales panel and their codes stop. Their business login keeps working. Their old clients and commission stay.`
        : `Turn off ${a.name}'s account? Login and their codes stop. Their old clients and commission stay.`
      : `Turn on ${a.name}'s account again? Login and codes start working.`;
    if (!(await confirmDialog(msg))) return;
    act({ action: "setActive", isActive: !a.isActive });
  };

  const remove = async () => {
    const linked = d.clients.length ? ` ${d.clients.length} business${d.clients.length === 1 ? "" : "es"} registered with their code will no longer be linked to anyone.` : "";
    const msg = a.sharedLogin
      ? `Delete ${a.name}'s sales account? They are removed from the sales team and their codes stop.${linked} Their business login keeps working. This cannot be undone.`
      : `Delete ${a.name}'s sales account? Their login is deleted and their codes stop.${linked} This cannot be undone.`;
    if (!(await confirmDialog(msg))) return;
    const r = await act({ action: "delete" });
    if (r?.deleted) router.replace("/admin/sales");
  };

  const createCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const r = await act({
      action: "createCode",
      planId: code.planId,
      days: code.days,
      maxUses: code.maxUses || undefined,
      validForDays: code.validForDays || undefined,
      note: code.note || undefined,
    });
    if (r) setCode({ ...code, maxUses: "", validForDays: "", note: "" });
  };
  const addPayout = async (e: React.FormEvent) => {
    e.preventDefault();
    const r = await act({ action: "addPayout", ...payout, reference: payout.reference || undefined, note: payout.note || undefined });
    if (r) setPayout({ amount: "", paidOn: todayIst(), method: "UPI", reference: "", note: "" });
  };
  const addAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    const r = await act({ action: "addAdjustment", ...adj });
    if (r) setAdj({ amount: "", date: todayIst(), note: "" });
  };
  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success("Copied");
    } catch {
      toast.error("Could not copy");
    }
  };

  return (
    <div className="grid gap-6">
      <div>
        <Link href="/admin/sales" className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-800 mb-2">
          <ArrowLeft className="w-4 h-4" aria-hidden="true" /> Sales Team
        </Link>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-[#0B2545] flex items-center gap-2">
              {a.name}
              <span className={`text-xs font-semibold rounded-full px-2 py-0.5 ${a.type === "CITY_PARTNER" ? "bg-violet-100 text-violet-800" : "bg-sky-100 text-sky-800"}`}>{partnerLabel(a.type)}</span>
              <span className={`text-xs font-semibold rounded-full px-2 py-0.5 ${a.isActive ? "bg-emerald-100 text-emerald-800" : "bg-gray-100 text-gray-600"}`}>{a.isActive ? "Active" : "Off"}</span>
            </h1>
            <p className="text-sm text-gray-500">
              {a.phone} · {a.email}
              {a.city ? ` · ${a.city}` : ""} · joined {fmtDate(a.createdAt)}
              {a.mustChangePassword ? " · has not set own password yet" : ""}
              {a.sharedLogin ? " · same login as their business account" : ""}
            </p>
            <p className="text-sm text-gray-500">
              Month {d.period.number} ({fmtDate(d.period.start)} to {fmtDate(d.period.end)}): <b className="text-gray-900">{d.period.sales} of {d.period.target} sales</b>
              {a.termsAgreedAt ? ` · agreed to the terms on ${fmtDate(a.termsAgreedAt)}` : ""}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {!a.sharedLogin && (
              <button type="button" disabled={busy} onClick={resetPassword} className="inline-flex items-center gap-1.5 h-10 px-4 rounded-lg border bg-white text-sm font-medium">
                <KeyRound className="w-4 h-4" aria-hidden="true" /> New password
              </button>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={toggleActive}
              className={`inline-flex items-center gap-1.5 h-10 px-4 rounded-lg border text-sm font-medium ${a.isActive ? "bg-white text-red-600 border-red-200" : "bg-emerald-600 text-white"}`}
            >
              <Power className="w-4 h-4" aria-hidden="true" /> {a.isActive ? "Turn off" : "Turn on"}
            </button>
            <button type="button" disabled={busy} onClick={remove} className="inline-flex items-center gap-1.5 h-10 px-4 rounded-lg border border-red-200 bg-white text-sm font-medium text-red-600">
              <Trash2 className="w-4 h-4" aria-hidden="true" /> Delete
            </button>
          </div>
        </div>
      </div>

      {newPassword && <LoginDetails title={`New password for ${a.name}`} name={a.name} email={a.email} phone={a.phone} password={newPassword} />}

      <TotalsCards r={d} />

      <section>
        <h2 className={`${sectionTitle} mb-3`}>Clients ({d.clients.length})</h2>
        <ClientsList clients={d.clients} />
      </section>

      <section className={card}>
        <h2 className={`${sectionTitle} mb-3`}>Payments to {a.name}</h2>
        <form onSubmit={addPayout} className="grid sm:grid-cols-6 gap-3 items-end mb-4">
          <label className={label}>
            Amount (₹) *
            <input required type="number" min={1} step="0.01" placeholder={d.totals.balance > 0 ? String(d.totals.balance) : ""} value={payout.amount} onChange={(e) => setPayout({ ...payout, amount: e.target.value })} className={input} />
          </label>
          <label className={label}>
            Date *
            <input required type="date" value={payout.paidOn} onChange={(e) => setPayout({ ...payout, paidOn: e.target.value })} className={input} />
          </label>
          <label className={label}>
            Paid by
            <select value={payout.method} onChange={(e) => setPayout({ ...payout, method: e.target.value })} className={input}>
              <option value="UPI">UPI</option>
              <option value="BANK">Bank transfer</option>
              <option value="CASH">Cash</option>
            </select>
          </label>
          <label className={label}>
            UPI / bank ref
            <input maxLength={100} value={payout.reference} onChange={(e) => setPayout({ ...payout, reference: e.target.value })} className={input} />
          </label>
          <label className={label}>
            Note
            <input maxLength={300} value={payout.note} onChange={(e) => setPayout({ ...payout, note: e.target.value })} className={input} />
          </label>
          <button type="submit" disabled={busy} className={btn}>
            Save payment
          </button>
        </form>
        <PayoutList
          rows={d.payouts}
          onDelete={async (payoutId) => {
            if (await confirmDialog("Remove this payment entry?")) act({ action: "deletePayout", payoutId });
          }}
        />
      </section>

      <section className={card}>
        <h2 className={`${sectionTitle} mb-1`}>Commission</h2>
        <p className="text-sm text-gray-500 mb-3">Added by itself when a client pays. For a special deal, add a bonus (or a deduction with a minus amount).</p>
        <form onSubmit={addAdjustment} className="grid sm:grid-cols-4 gap-3 items-end mb-4">
          <label className={label}>
            Amount (₹) *
            <input required type="number" step="0.01" placeholder="500 or -200" value={adj.amount} onChange={(e) => setAdj({ ...adj, amount: e.target.value })} className={input} />
          </label>
          <label className={label}>
            Date *
            <input required type="date" value={adj.date} onChange={(e) => setAdj({ ...adj, date: e.target.value })} className={input} />
          </label>
          <label className={label}>
            Reason *
            <input required minLength={2} maxLength={300} value={adj.note} onChange={(e) => setAdj({ ...adj, note: e.target.value })} className={input} />
          </label>
          <button type="submit" disabled={busy} className={btn}>
            Add
          </button>
        </form>
        <CommissionList
          rows={d.commissions}
          onDelete={async (commissionId) => {
            if (await confirmDialog("Remove this bonus / deduction?")) act({ action: "deleteAdjustment", commissionId });
          }}
        />
      </section>

      <section className={card}>
        <h2 className={`${sectionTitle} mb-3`}>Trial codes</h2>
        <div className="grid gap-2 mb-4">
          {d.codes.map((c) => (
            <div key={c.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3">
              <div>
                <p className="font-mono font-bold text-lg text-[#0B2545] flex items-center gap-2">
                  {c.code}
                  <button type="button" onClick={() => copy(c.code)} aria-label={`Copy ${c.code}`} className="text-gray-400 hover:text-gray-700">
                    <Copy className="w-4 h-4" />
                  </button>
                </p>
                <p className="text-xs text-gray-500">
                  {c.days}-day trial · {c.plan} · used {c.usedCount}
                  {c.maxUses != null ? `/${c.maxUses}` : ""}
                  {c.expiresAt ? ` · valid till ${fmtDate(c.expiresAt)}` : ""}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className={`text-xs font-semibold rounded-full px-2 py-0.5 ${c.isActive ? "bg-emerald-100 text-emerald-800" : "bg-gray-100 text-gray-600"}`}>{c.isActive ? "Working" : c.enabled ? "Expired / used up" : "Off"}</span>
                <button type="button" disabled={busy} onClick={() => act({ action: "setCodeActive", codeId: c.id, isActive: !c.enabled })} className="h-8 px-3 rounded-lg border text-xs font-medium bg-white">
                  {c.enabled ? "Turn off" : "Turn on"}
                </button>
              </div>
            </div>
          ))}
        </div>
        <form onSubmit={createCode} className="grid sm:grid-cols-6 gap-3 items-end">
          <label className={`${label} sm:col-span-2`}>
            Plan during trial
            <select value={code.planId} onChange={(e) => setCode({ ...code, planId: e.target.value })} className={input}>
              {d.plans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </label>
          <label className={label}>
            Trial days
            <input required type="number" min={1} max={90} value={code.days} onChange={(e) => setCode({ ...code, days: e.target.value })} className={input} />
          </label>
          <label className={label}>
            Max uses
            <input type="number" min={1} placeholder="No limit" value={code.maxUses} onChange={(e) => setCode({ ...code, maxUses: e.target.value })} className={input} />
          </label>
          <label className={label}>
            Valid for days
            <input type="number" min={1} max={365} placeholder="Always" value={code.validForDays} onChange={(e) => setCode({ ...code, validForDays: e.target.value })} className={input} />
          </label>
          <button type="submit" disabled={busy} className={btn}>
            Make code
          </button>
        </form>
      </section>

      <form onSubmit={save} className={`${card} grid gap-5`}>
        <h2 className={sectionTitle}>Details and deal</h2>
        <AgentForm value={form} onChange={setForm} />
        {formError && (
          <p className="text-sm text-red-600" role="alert">
            {formError}
          </p>
        )}
        <button type="submit" disabled={busy} className="h-11 rounded-lg bg-[#1E6FD9] hover:bg-[#1558B0] disabled:opacity-60 text-white font-semibold">
          {busy ? "Saving…" : "Save details"}
        </button>
      </form>

      <p className="text-xs text-gray-500">Balance now: {inr(d.totals.balance)}</p>
    </div>
  );
}
