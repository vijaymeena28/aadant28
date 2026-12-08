"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { ChevronRight, Plus, X } from "lucide-react";
import { inr } from "@/components/sales/report-view";
import { AgentForm, EMPTY_AGENT, LoginDetails, agentPayload, type AgentFormValue } from "./agent-form";

interface Agent {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  city: string | null;
  firstPercent: number;
  renewPercent: number;
  isActive: boolean;
  codes: string[];
  clients: number;
  paidClients: number;
  earned: number;
  paidOut: number;
  balance: number;
}

// Sales Team — sales person banao (email + mobile), uska code, aur sabka hisaab ek nazar mein
export default function AdminSalesTeam() {
  const [agents, setAgents] = useState<Agent[] | null>(null);
  const [plans, setPlans] = useState<{ id: string; label: string }[]>([]);
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState<AgentFormValue>(EMPTY_AGENT);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [created, setCreated] = useState<{ name: string; email: string; phone: string; code: string; password: string } | null>(null);

  const load = useCallback(async () => {
    try {
      const j = await (await fetch("/api/admin/sales", { cache: "no-store" })).json();
      if (!j.success) return toast.error(j.error);
      setAgents(j.data.agents);
      setPlans(j.data.plans);
      setForm((f) => (f.planId ? f : { ...f, planId: j.data.plans[0]?.id ?? "" }));
    } catch {
      toast.error("Could not load the sales team");
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSaving(true);
    try {
      const j = await (
        await fetch("/api/admin/sales", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...agentPayload(form), planId: form.planId, days: form.days }),
        })
      ).json();
      if (!j.success) return setError(j.error || "Could not save");
      setCreated(j.data);
      setAdding(false);
      setForm({ ...EMPTY_AGENT, planId: plans[0]?.id ?? "" });
      load();
    } catch {
      setError("Network problem — please try again");
    } finally {
      setSaving(false);
    }
  };

  const total = (k: "clients" | "paidClients" | "earned" | "paidOut" | "balance") => (agents ?? []).reduce((n, a) => n + a[k], 0);

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#0B2545]">Sales Team</h1>
          <p className="text-gray-500 text-sm">Each sales person gets a login and their own trial code. Businesses that register with the code are counted as theirs.</p>
        </div>
        {!adding && (
          <button type="button" onClick={() => setAdding(true)} className="inline-flex items-center gap-1.5 h-10 px-4 rounded-lg bg-[#1E6FD9] hover:bg-[#1558B0] text-white text-sm font-semibold">
            <Plus className="w-4 h-4" aria-hidden="true" /> Add sales person
          </button>
        )}
      </div>

      {created && (
        <div className="relative">
          <LoginDetails {...created} title={`${created.name} is added`} />
          <button type="button" onClick={() => setCreated(null)} aria-label="Close" className="absolute top-3 right-3 w-8 h-8 flex items-center justify-center text-gray-500">
            <X className="w-5 h-5" />
          </button>
        </div>
      )}

      {adding && (
        <form onSubmit={create} className="bg-white rounded-xl border p-5 sm:p-6 grid gap-5">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-[#0B2545]">New sales person</h2>
            <button type="button" onClick={() => setAdding(false)} aria-label="Close" className="w-8 h-8 flex items-center justify-center text-gray-500">
              <X className="w-5 h-5" />
            </button>
          </div>
          <AgentForm value={form} onChange={setForm} plans={plans} withCode />
          {error && (
            <p className="text-sm text-red-600" role="alert">
              {error}
            </p>
          )}
          <button type="submit" disabled={saving} className="h-11 rounded-lg bg-[#1E6FD9] hover:bg-[#1558B0] disabled:opacity-60 text-white font-semibold">
            {saving ? "Saving…" : "Create account and code"}
          </button>
        </form>
      )}

      {agents && agents.length > 0 && (
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
          {[
            ["Sales people", String(agents.filter((a) => a.isActive).length)],
            ["Businesses registered", String(total("clients"))],
            ["Paid clients", String(total("paidClients"))],
            ["Commission earned", inr(total("earned"))],
            ["Balance to pay", inr(total("balance"))],
          ].map(([k, v]) => (
            <div key={k} className="bg-white rounded-xl border p-4">
              <p className="text-xs text-gray-500">{k}</p>
              <p className="text-xl font-bold text-[#0B2545]">{v}</p>
            </div>
          ))}
        </div>
      )}

      {!agents ? (
        <div className="h-40 rounded-xl bg-white border animate-pulse" />
      ) : agents.length === 0 ? (
        <div className="bg-white rounded-xl border p-8 text-center text-gray-500">No sales person yet. Click “Add sales person”.</div>
      ) : (
        <div className="bg-white rounded-xl border divide-y">
          {agents.map((a) => (
            <Link key={a.id} href={`/admin/sales/${a.id}`} className="flex flex-wrap items-center gap-x-6 gap-y-2 p-4 hover:bg-gray-50">
              <div className="min-w-[200px] flex-1">
                <p className="font-semibold text-gray-900 flex items-center gap-2">
                  {a.name}
                  {!a.isActive && <span className="text-xs font-semibold rounded-full px-2 py-0.5 bg-gray-100 text-gray-600">Off</span>}
                </p>
                <p className="text-sm text-gray-500">
                  {a.phone || "—"} · {a.email}
                  {a.city ? ` · ${a.city}` : ""}
                </p>
                <p className="text-xs text-gray-500 mt-0.5">
                  {a.firstPercent}% first · {a.renewPercent}% renewal
                  {a.codes.length ? ` · code ${a.codes.join(", ")}` : ""}
                </p>
              </div>
              <div className="grid grid-cols-4 gap-4 text-sm">
                <div>
                  <p className="text-xs text-gray-500">Registered</p>
                  <p className="font-semibold">{a.clients}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-500">Paid</p>
                  <p className="font-semibold">{a.paidClients}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-500">Earned</p>
                  <p className="font-semibold">{inr(a.earned)}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-500">Balance</p>
                  <p className={`font-semibold ${a.balance > 0 ? "text-amber-700" : ""}`}>{inr(a.balance)}</p>
                </div>
              </div>
              <ChevronRight className="w-5 h-5 text-gray-400 hidden sm:block" aria-hidden="true" />
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
