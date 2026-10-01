"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { confirmDialog } from "@/components/dialogs";

interface TrialCode {
  id: string;
  code: string;
  planName: string;
  days: number;
  maxUses: number | null;
  expiresAt: string | null;
  isActive: boolean;
  note: string | null;
  createdAt: string;
  usedCount: number;
  redemptions: { name: string; email: string; at: string }[];
}

const input = "w-full px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#1E6FD9]";
const fmt = (d: string) =>
  new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });

function statusOf(c: TrialCode) {
  if (!c.isActive) return { label: "Disabled", cls: "bg-gray-100 text-gray-600" };
  if (c.expiresAt && new Date(c.expiresAt) < new Date()) return { label: "Expired", cls: "bg-red-100 text-red-700" };
  if (c.maxUses != null && c.usedCount >= c.maxUses) return { label: "Limit reached", cls: "bg-amber-100 text-amber-800" };
  return { label: "Active", cls: "bg-emerald-100 text-emerald-700" };
}

// Trial codes — code banao, jis owner ko do woh Subscription page pe daal ke trial le
export default function AdminTrialCodes() {
  const [codes, setCodes] = useState<TrialCode[]>([]);
  const [plans, setPlans] = useState<{ id: string; displayName: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ planId: "", days: "7", validForDays: "", maxUses: "", note: "" });

  const load = useCallback(async () => {
    try {
      const j = await (await fetch("/api/admin/trial-codes")).json();
      if (j.success) {
        setCodes(j.data.codes);
        setPlans(j.data.plans);
        setForm((f) => (f.planId || !j.data.plans[0] ? f : { ...f, planId: j.data.plans[0].id }));
      } else toast.error(j.error);
    } catch {
      toast.error("Could not load trial codes");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const call = async (body: object) => {
    setSaving(true);
    try {
      const j = await (
        await fetch("/api/admin/trial-codes", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        })
      ).json();
      if (!j.success) toast.error(j.error);
      else load();
      return j.success ? j : null;
    } catch {
      toast.error("Network problem — please try again");
      return null;
    } finally {
      setSaving(false);
    }
  };

  const copy = async (text: string, label = text) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`Copied ${label}`);
    } catch {
      toast.error("Could not copy — please select it and copy by hand");
    }
  };

  // Register link jisme code pehle se bhara ho — WhatsApp pe bhejne ke liye
  const inviteLink = (code: string) => `${window.location.origin}/register?code=${encodeURIComponent(code)}`;

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    const j = await call({
      action: "create",
      planId: form.planId,
      days: parseInt(form.days) || 7,
      validForDays: form.validForDays ? parseInt(form.validForDays) : undefined,
      maxUses: form.maxUses ? parseInt(form.maxUses) : undefined,
      note: form.note || undefined,
    });
    if (j) {
      toast.success(`Code ${j.data.code} created`);
      copy(j.data.code);
      setForm((f) => ({ ...f, note: "" }));
    }
  };

  const toggle = async (c: TrialCode) => {
    if (c.isActive && !(await confirmDialog(`Disable ${c.code}? Nobody will be able to use it. Trials already started keep running.`, { confirmLabel: "Disable", danger: true }))) return;
    call({ action: "setActive", codeId: c.id, isActive: !c.isActive });
  };

  return (
    <div className="max-w-4xl">
      <h1 className="text-2xl font-bold text-gray-900 mb-1">Trial Codes</h1>
      <p className="text-sm text-gray-500 mb-6">
        Create a code and share it with the restaurant owners you choose. They enter it on their Subscription page to start
        the free trial. Each account can take only one free trial, ever.
      </p>

      {/* Naya code */}
      <form onSubmit={create} className="bg-white rounded-xl border p-5 mb-8 space-y-3">
        <h2 className="font-semibold text-gray-900">Create a trial code</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="text-sm">
            <span className="block text-gray-600 mb-1">Plan to unlock</span>
            <select value={form.planId} onChange={(e) => setForm({ ...form, planId: e.target.value })} className={input}>
              {plans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.displayName}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            <span className="block text-gray-600 mb-1">Trial length (days)</span>
            <input type="number" min={1} max={90} value={form.days} onChange={(e) => setForm({ ...form, days: e.target.value })} className={input} />
          </label>
          <label className="text-sm">
            <span className="block text-gray-600 mb-1">Code valid for (days, optional)</span>
            <input
              type="number"
              min={1}
              max={365}
              value={form.validForDays}
              onChange={(e) => setForm({ ...form, validForDays: e.target.value })}
              placeholder="No expiry"
              className={input}
            />
          </label>
          <label className="text-sm">
            <span className="block text-gray-600 mb-1">Max restaurants (optional)</span>
            <input
              type="number"
              min={1}
              value={form.maxUses}
              onChange={(e) => setForm({ ...form, maxUses: e.target.value })}
              placeholder="Unlimited"
              className={input}
            />
          </label>
        </div>
        <label className="text-sm block">
          <span className="block text-gray-600 mb-1">Note (only you see this)</span>
          <input value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} maxLength={200} placeholder="e.g. Jaipur demo leads" className={input} />
        </label>
        <button
          type="submit"
          disabled={saving || !form.planId}
          className="px-5 py-2.5 bg-[#1E6FD9] hover:bg-[#1558B0] disabled:bg-[#9CC4F0] text-white font-semibold rounded-lg text-sm"
        >
          {saving ? "Saving…" : "Generate code"}
        </button>
        {plans.length === 0 && !loading && <p className="text-sm text-red-600">No active plan exists — create a plan first.</p>}
      </form>

      {/* Codes */}
      {loading ? (
        <p className="text-sm text-gray-500">Loading…</p>
      ) : codes.length === 0 ? (
        <p className="bg-white rounded-xl border p-6 text-sm text-gray-500">No trial codes yet.</p>
      ) : (
        <div className="space-y-4">
          {codes.map((c) => {
            const st = statusOf(c);
            return (
              <div key={c.id} className={`bg-white rounded-xl border p-5 ${c.isActive ? "" : "opacity-70"}`}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-lg tracking-wider">{c.code}</span>
                      <button onClick={() => copy(c.code)} className="text-xs px-2 py-1 rounded bg-[#E8F3FE] text-[#1558B0]">
                        Copy
                      </button>
                      <button
                        onClick={() => copy(inviteLink(c.code), "invite link")}
                        className="text-xs px-2 py-1 rounded bg-[#E8F3FE] text-[#1558B0]"
                      >
                        Copy invite link
                      </button>
                      <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${st.cls}`}>{st.label}</span>
                    </div>
                    <p className="text-xs text-gray-500 mt-1">
                      {c.planName} · {c.days}-day trial · used {c.usedCount}
                      {c.maxUses != null ? ` / ${c.maxUses}` : " (no limit)"} · created {fmt(c.createdAt)}
                      {c.expiresAt && ` · code valid till ${fmt(c.expiresAt)}`}
                      {c.note && ` · ${c.note}`}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => toggle(c)}
                      className={`text-sm px-3 py-2 rounded-lg ${c.isActive ? "bg-red-50 text-red-600" : "bg-emerald-50 text-emerald-700"}`}
                    >
                      {c.isActive ? "Disable" : "Enable"}
                    </button>
                  </div>
                </div>

                <div className="mt-4 text-sm">
                  <div>
                    <p className="font-medium text-gray-700 mb-1">Used by ({c.usedCount})</p>
                    {c.redemptions.length === 0 ? (
                      <p className="text-gray-400">Not used yet.</p>
                    ) : (
                      <ul className="space-y-0.5">
                        {c.redemptions.map((r, i) => (
                          <li key={i} className="text-gray-700">
                            {r.name} <span className="text-gray-500">({r.email})</span> · {fmt(r.at)}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
