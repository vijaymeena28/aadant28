"use client";

// SHARED (sab apps) — admin: register hue accounts jinka abhi business nahi bana. Har app ka plan alag; plan dena: /api/admin/plans (grantUser)
import { useCallback, useEffect, useMemo, useState } from "react";
import { Gift, MessageCircle, Phone } from "lucide-react";
import { confirmDialog } from "@/components/dialogs";
import { daysLeft, fmt, postPlanAction } from "../plan-tools";

type Product = "RESTAURANT" | "HOTEL" | "BILLIARD" | "GYM";

const APPS: { key: Product; label: string; color: string }[] = [
  { key: "GYM", label: "Gym", color: "bg-orange-100 text-orange-700" },
  { key: "RESTAURANT", label: "Restaurant", color: "bg-rose-100 text-rose-700" },
  { key: "HOTEL", label: "Hotel", color: "bg-sky-100 text-sky-700" },
  { key: "BILLIARD", label: "Billiard", color: "bg-emerald-100 text-emerald-700" },
];
const app = (p: Product) => APPS.find((a) => a.key === p)!;

interface Row {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  createdAt: string;
  signupProduct: Product | null;
  // Ad se aaya toh — "facebook" + campaign naam
  signupSource: string | null;
  signupCampaign: string | null;
  freeAccount: boolean;
  plans: { id: string; product: Product; name: string; source: string; endDate: string; active: boolean }[];
}

interface PlanOpt {
  id: string;
  displayName: string;
  product: Product;
}

// WhatsApp ke liye 91 + 10 ank
const waNumber = (p: string) => {
  const d = p.replace(/\D/g, "");
  return d.length === 10 ? `91${d}` : d;
};

export default function AdminSignups() {
  const [rows, setRows] = useState<Row[]>([]);
  const [plans, setPlans] = useState<PlanOpt[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"ALL" | Product | "UNKNOWN">("ALL");
  const [grantFor, setGrantFor] = useState<Row | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/signups");
      const j = await res.json();
      if (j.success) {
        setRows(j.data.users);
        setPlans(j.data.plans);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter(
      (r) =>
        (filter === "ALL" || (filter === "UNKNOWN" ? !r.signupProduct : r.signupProduct === filter)) &&
        (!q || r.name.toLowerCase().includes(q) || r.email.toLowerCase().includes(q) || (r.phone || "").includes(q))
    );
  }, [rows, search, filter]);

  const revoke = async (r: Row, p: Row["plans"][number]) => {
    if (!(await confirmDialog(`End the ${app(p.product).label} plan for "${r.name}" now?`))) return;
    if (await postPlanAction({ action: "revoke", subscriptionId: p.id })) load();
  };

  if (loading) return <p className="text-gray-500 py-20 text-center">Loading sign-ups...</p>;

  const count = (k: Product | "UNKNOWN") => rows.filter((r) => (k === "UNKNOWN" ? !r.signupProduct : r.signupProduct === k)).length;

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3 mb-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">New Signups</h1>
          <p className="text-sm text-gray-500">{rows.length} accounts registered but no business set up yet</p>
        </div>
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search name, email or phone"
          className="w-full sm:w-80 px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#1E6FD9]"
        />
      </div>

      <div className="flex flex-wrap gap-2 mb-4">
        {(["ALL", ...APPS.map((a) => a.key), "UNKNOWN"] as const).map((f) =>
          f === "UNKNOWN" && !count("UNKNOWN") ? null : (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`px-3 py-1.5 rounded-lg text-sm font-medium ${filter === f ? "bg-[#1E6FD9] text-white" : "bg-white border text-gray-600"}`}
            >
              {f === "ALL" ? `All (${rows.length})` : f === "UNKNOWN" ? `App not known (${count(f)})` : `${app(f).label} (${count(f)})`}
            </button>
          )
        )}
      </div>

      <div className="bg-white rounded-xl border overflow-x-auto">
        <table className="w-full min-w-[900px]">
          <thead className="bg-gray-50 border-b">
            <tr>
              {["Account", "Came from", "Registered", "Plan", ""].map((h) => (
                <th key={h} className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y">
            {shown.map((r) => (
              <tr key={r.id} className="align-top">
                <td className="px-4 py-3 text-sm">
                  <p className="font-semibold text-gray-900">{r.name}</p>
                  <p className="text-xs text-gray-500">{r.email}{r.phone ? ` · ${r.phone}` : ""}</p>
                  {r.phone && (
                    <div className="flex gap-3 mt-1.5">
                      <a href={`tel:${r.phone}`} className="text-xs font-medium text-[#1E6FD9] hover:underline">
                        <Phone className="w-3.5 h-3.5 inline" aria-hidden="true" /> Call
                      </a>
                      <a href={`https://wa.me/${waNumber(r.phone)}`} target="_blank" rel="noreferrer" className="text-xs font-medium text-emerald-700 hover:underline">
                        <MessageCircle className="w-3.5 h-3.5 inline" aria-hidden="true" /> WhatsApp
                      </a>
                    </div>
                  )}
                </td>
                <td className="px-4 py-3">
                  {r.signupProduct ? (
                    <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${app(r.signupProduct).color}`}>{app(r.signupProduct).label}</span>
                  ) : (
                    <span className="text-gray-400">—</span>
                  )}
                  {r.signupSource && (
                    <p className="text-xs text-gray-500 mt-1.5">
                      via <b className="text-gray-700">{r.signupSource}</b>
                      {r.signupCampaign ? ` · ${r.signupCampaign}` : ""}
                    </p>
                  )}
                </td>
                <td className="px-4 py-3 text-sm text-gray-600">{fmt(r.createdAt)}</td>
                <td className="px-4 py-3 text-sm">
                  {r.freeAccount ? (
                    <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-indigo-100 text-indigo-700">Free account</span>
                  ) : r.plans.length === 0 ? (
                    <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-gray-100 text-gray-600">Not subscribed</span>
                  ) : (
                    r.plans.map((p) => {
                      const left = daysLeft(p.endDate);
                      return (
                        <div key={p.id} className="mb-1.5">
                          <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${app(p.product).color}`}>{app(p.product).label}</span>{" "}
                          <span className="text-gray-900">{p.name}</span>
                          <span className="text-xs text-gray-500">{p.source === "ADMIN_GRANT" ? " · free (admin)" : p.source === "TRIAL_CODE" ? " · trial code" : p.source === "FREE_TRIAL" ? " · free trial" : ""}</span>
                          <p className={`text-xs ${!p.active ? "text-red-600" : left <= 3 ? "text-amber-600" : "text-gray-500"}`}>
                            {p.active ? `till ${fmt(p.endDate)} · ${left} days left` : `ended ${fmt(p.endDate)}`}
                            {p.active && (
                              <button onClick={() => revoke(r, p)} className="ml-2 text-red-500 hover:underline">End</button>
                            )}
                          </p>
                        </div>
                      );
                    })
                  )}
                </td>
                <td className="px-4 py-3 text-right whitespace-nowrap">
                  {!r.freeAccount && (
                    <button onClick={() => setGrantFor(r)} className="text-sm font-medium text-[#1E6FD9] hover:underline">
                      <Gift className="w-4 h-4 inline" aria-hidden="true" /> Give free plan
                    </button>
                  )}
                </td>
              </tr>
            ))}
            {shown.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-10 text-center text-gray-500">{rows.length ? "No accounts match." : "No pending sign-ups."}</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {grantFor && (
        <GrantUserModal
          user={grantFor}
          plans={plans}
          onClose={() => setGrantFor(null)}
          onDone={() => {
            setGrantFor(null);
            load();
          }}
        />
      )}
    </div>
  );
}

// App chuno → usi app ke plans; plan sirf usi app mein chalega
function GrantUserModal({ user, plans, onClose, onDone }: { user: Row; plans: PlanOpt[]; onClose: () => void; onDone: () => void }) {
  const firstApp = user.signupProduct ?? APPS[0].key;
  const [product, setProduct] = useState<Product>(firstApp);
  const appPlans = plans.filter((p) => p.product === product);
  const [planId, setPlanId] = useState(appPlans[0]?.id || "");
  const [days, setDays] = useState("7");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const running = user.plans.find((p) => p.product === product && p.active);

  const pickApp = (p: Product) => {
    setProduct(p);
    setPlanId(plans.find((x) => x.product === p)?.id || "");
  };

  const submit = async () => {
    setSaving(true);
    const ok = await postPlanAction({ action: "grantUser", userId: user.id, planId, days: parseInt(days) || 0, note: note || undefined });
    setSaving(false);
    if (ok) onDone();
  };

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl p-6 max-w-md w-full">
        <h2 className="text-lg font-bold text-gray-900 mb-1">Give free plan</h2>
        <p className="text-sm text-gray-500 mb-4">{user.name} · {user.email}</p>

        <label className="block text-xs text-gray-500 mb-1">App (the plan works only in this app)</label>
        <div className="flex flex-wrap gap-2 mb-3">
          {APPS.map((a) => (
            <button
              key={a.key}
              onClick={() => pickApp(a.key)}
              className={`px-3 py-1.5 rounded-lg text-sm border ${product === a.key ? "bg-[#1E6FD9] border-[#1E6FD9] text-white" : "bg-white"}`}
            >
              {a.label}{user.signupProduct === a.key ? " ★" : ""}
            </button>
          ))}
        </div>
        {user.signupProduct && user.signupProduct !== product && (
          <p className="text-xs text-amber-700 bg-amber-50 rounded-lg px-3 py-2 mb-3">This account registered from {app(user.signupProduct).label}, not {app(product).label}.</p>
        )}

        <label className="block text-xs text-gray-500 mb-1">Plan</label>
        {appPlans.length ? (
          <select value={planId} onChange={(e) => setPlanId(e.target.value)} className="w-full px-3 py-2 border rounded-lg text-sm mb-3">
            {appPlans.map((p) => (
              <option key={p.id} value={p.id}>{p.displayName}</option>
            ))}
          </select>
        ) : (
          <p className="text-sm text-red-600 mb-3">No active {app(product).label} plan. Add one in Plans first.</p>
        )}

        <label className="block text-xs text-gray-500 mb-1">Free for</label>
        <div className="flex flex-wrap gap-2 mb-2">
          {[["7", "7 days"], ["15", "15 days"], ["30", "30 days"]].map(([v, l]) => (
            <button
              key={v}
              onClick={() => setDays(v)}
              className={`px-3 py-1.5 rounded-lg text-sm border ${days === v ? "bg-[#1E6FD9] border-[#1E6FD9] text-white" : "bg-white"}`}
            >
              {l}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2 mb-3">
          <input type="number" min={1} max={3650} value={days} onChange={(e) => setDays(e.target.value)} className="w-28 px-3 py-2 border rounded-lg text-sm" />
          <span className="text-sm text-gray-500">days (custom)</span>
        </div>
        {running && <p className="text-xs text-gray-500 mb-3">A {app(product).label} plan is running — days are added after {fmt(running.endDate)}.</p>}

        <label className="block text-xs text-gray-500 mb-1">Note (optional)</label>
        <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Free trial, demo" className="w-full px-3 py-2 border rounded-lg text-sm mb-5" />
        <div className="flex gap-2">
          <button onClick={submit} disabled={saving || !planId} className="flex-1 py-2.5 bg-[#1E6FD9] hover:bg-[#1558B0] disabled:bg-[#9CC4F0] text-white font-semibold rounded-lg">
            {saving ? "Saving..." : `Give ${days || 0} days free (${app(product).label})`}
          </button>
          <button onClick={onClose} className="px-4 py-2.5 bg-gray-100 rounded-lg">Cancel</button>
        </div>
      </div>
    </div>
  );
}
