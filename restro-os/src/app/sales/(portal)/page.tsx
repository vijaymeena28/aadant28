"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Copy, KeyRound } from "lucide-react";
import { DEMO_NOTE, DemoCards } from "@/components/team/demo-cards";
import { ClientsList, CommissionList, DetailsList, PayoutList, RulesText, TermsCard, TotalsCards, card, fmtDate, sectionTitle, type SalesReport } from "@/components/sales/report-view";

const input = "w-full h-11 px-3 border border-gray-300 rounded-lg text-[15px] focus:outline-none focus:ring-2 focus:ring-[#1E6FD9]";

// Sales person ka apna hisaab — kitne % pe kaam, kitne business, kitna commission, apni details
export default function SalesHome() {
  const [r, setR] = useState<SalesReport | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const j = await (await fetch("/api/sales/me", { cache: "no-store" })).json();
      if (j.success) setR(j.data);
      else setError(j.error || "Could not load");
    } catch {
      setError("Network problem — please try again");
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  if (error) return <p className="text-red-600">{error}</p>;
  if (!r) return <div className="h-64 rounded-xl bg-white border animate-pulse" />;

  // Admin ka diya password — pehle naya banao
  if (r.agent.mustChangePassword) {
    return (
      <div className="max-w-md mx-auto">
        <h1 className="text-2xl font-bold text-[#0B2545] mb-1">Welcome, {r.agent.name}!</h1>
        <p className="text-gray-500 mb-5">Please set your own password first. Use the password the AADANT28 team gave you as the current password.</p>
        <PasswordForm onDone={load} />
      </div>
    );
  }

  const copy = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      toast.success("Code copied");
    } catch {
      toast.error("Could not copy — please select and copy it");
    }
  };
  const liveCodes = r.codes.filter((c) => c.isActive);

  return (
    <div className="grid gap-6">
      <div>
        <h1 className="text-2xl font-bold text-[#0B2545]">Hello, {r.agent.name}</h1>
        <p className="text-gray-500">Your clients and commission, updated when a client pays.</p>
      </div>

      <TotalsCards r={r} />

      <section className={card}>
        <h2 className={sectionTitle}>Your trial code</h2>
        <p className="text-sm text-gray-500 mb-3">Give this code to a new business. They enter it when they register (Restaurant, Hotel, Billiard or Gym) — then the business is counted as yours.</p>
        {liveCodes.length === 0 ? (
          <p className="text-sm text-amber-700">You have no active code. Please ask the AADANT28 team.</p>
        ) : (
          <div className="grid gap-2">
            {liveCodes.map((c) => (
              <div key={c.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-[#9CC4F0] bg-[#F6FAFF] p-3">
                <div>
                  <p className="font-mono text-2xl font-bold tracking-wider text-[#0B2545]">{c.code}</p>
                  <p className="text-xs text-gray-500">
                    {c.days}-day free trial
                    {c.maxUses != null ? ` · ${c.usedCount}/${c.maxUses} used` : ` · used ${c.usedCount} time${c.usedCount === 1 ? "" : "s"}`}
                    {c.expiresAt ? ` · valid till ${fmtDate(c.expiresAt)}` : ""}
                  </p>
                </div>
                <button type="button" onClick={() => copy(c.code)} className="inline-flex items-center gap-1.5 h-10 px-4 rounded-lg bg-[#1E6FD9] hover:bg-[#1558B0] text-white text-sm font-semibold">
                  <Copy className="w-4 h-4" aria-hidden="true" /> Copy
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      <section>
        <h2 className={sectionTitle}>Demo accounts</h2>
        <p className="text-sm text-gray-500 mb-3">Show these to a new business. {DEMO_NOTE}</p>
        <DemoCards />
      </section>

      <section className={card}>
        <h2 className={`${sectionTitle} mb-3`}>Your terms</h2>
        <TermsCard r={r} />
      </section>

      <section className={card}>
        <h2 className={`${sectionTitle} mb-2`}>How your commission is counted now</h2>
        <RulesText a={r.agent} />
      </section>

      <section>
        <h2 className={`${sectionTitle} mb-3`}>Your clients ({r.clients.length})</h2>
        <ClientsList clients={r.clients} />
      </section>

      <section>
        <h2 className={`${sectionTitle} mb-3`}>Commission</h2>
        <CommissionList rows={r.commissions} />
      </section>

      <section>
        <h2 className={`${sectionTitle} mb-3`}>Payments to you</h2>
        <PayoutList rows={r.payouts} />
      </section>

      <section className={card}>
        <h2 className={`${sectionTitle} mb-1`}>Your details</h2>
        <p className="text-sm text-gray-500 mb-3">To change these, please contact the AADANT28 team.</p>
        <DetailsList a={r.agent} />
      </section>

      <details className={card}>
        <summary className="cursor-pointer font-semibold text-[#0B2545] flex items-center gap-2">
          <KeyRound className="w-4 h-4" aria-hidden="true" /> Change password
        </summary>
        <div className="mt-4 max-w-md">
          <PasswordForm onDone={() => toast.success("Password changed")} />
        </div>
      </details>
    </div>
  );
}

function PasswordForm({ onDone }: { onDone: () => void }) {
  const [f, setF] = useState({ currentPassword: "", newPassword: "", confirm: "" });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (f.newPassword !== f.confirm) return setError("The two new passwords do not match");
    setSaving(true);
    try {
      const j = await (
        await fetch("/api/sales/password", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ currentPassword: f.currentPassword, newPassword: f.newPassword }),
        })
      ).json();
      if (!j.success) setError(j.error || "Could not change the password");
      else {
        setF({ currentPassword: "", newPassword: "", confirm: "" });
        onDone();
      }
    } catch {
      setError("Network problem — please try again");
    } finally {
      setSaving(false);
    }
  };
  return (
    <form onSubmit={submit} className="bg-white rounded-xl border p-5 grid gap-3">
      <label className="grid gap-1 text-sm font-medium text-gray-700">
        Current password
        <input type="password" required autoComplete="current-password" value={f.currentPassword} onChange={(e) => setF({ ...f, currentPassword: e.target.value })} className={input} />
      </label>
      <label className="grid gap-1 text-sm font-medium text-gray-700">
        New password (at least 8 letters)
        <input type="password" required minLength={8} autoComplete="new-password" value={f.newPassword} onChange={(e) => setF({ ...f, newPassword: e.target.value })} className={input} />
      </label>
      <label className="grid gap-1 text-sm font-medium text-gray-700">
        New password again
        <input type="password" required minLength={8} autoComplete="new-password" value={f.confirm} onChange={(e) => setF({ ...f, confirm: e.target.value })} className={input} />
      </label>
      {error && (
        <p className="text-sm text-red-600" role="alert">
          {error}
        </p>
      )}
      <button type="submit" disabled={saving} className="h-11 rounded-lg bg-[#1E6FD9] hover:bg-[#1558B0] disabled:opacity-60 text-white font-semibold">
        {saving ? "Saving…" : "Save password"}
      </button>
    </form>
  );
}
