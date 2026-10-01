"use client";

import { toast } from "sonner";
import { confirmDialog } from "@/components/dialogs";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Gift } from "lucide-react";

interface Row {
  id: string;
  name: string;
  slug: string;
  city: string | null;
  phone: string | null;
  createdAt: string;
  orders: number;
  owners: { name: string; email: string; phone: string | null }[];
  status: "ACTIVE" | "EXPIRED" | "NEVER" | "FREE_ACCOUNT";
  validTill: string | null;
  plan: { id: string; name: string; source: string; note: string | null } | null;
}

const STATUS: Record<Row["status"], { label: string; color: string }> = {
  ACTIVE: { label: "Active", color: "bg-emerald-100 text-emerald-700" },
  EXPIRED: { label: "Expired", color: "bg-red-100 text-red-700" },
  NEVER: { label: "Not subscribed", color: "bg-gray-100 text-gray-600" },
  FREE_ACCOUNT: { label: "Free account", color: "bg-indigo-100 text-indigo-700" },
};

const fmt = (d: string) => new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
const daysLeft = (d: string) => Math.ceil((new Date(d).getTime() - Date.now()) / 86400000);

export default function AdminRestaurants() {
  const [rows, setRows] = useState<Row[]>([]);
  const [plans, setPlans] = useState<{ id: string; displayName: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"ALL" | Row["status"]>("ALL");

  const [grantFor, setGrantFor] = useState<Row | null>(null);
  const [grant, setGrant] = useState({ planId: "", days: "30", note: "" });
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/restaurants");
      const j = await res.json();
      if (j.success) {
        setRows(j.data.restaurants);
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
        (filter === "ALL" || r.status === filter) &&
        (!q ||
          r.name.toLowerCase().includes(q) ||
          (r.city || "").toLowerCase().includes(q) ||
          r.owners.some((o) => o.email.toLowerCase().includes(q) || o.name.toLowerCase().includes(q) || (o.phone || "").includes(q)))
    );
  }, [rows, search, filter]);

  const post = async (body: object) => {
    setSaving(true);
    try {
      const res = await fetch("/api/admin/restaurants", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const j = await res.json();
      if (!j.success) toast.error(j.error);
      return j.success;
    } finally {
      setSaving(false);
    }
  };

  const openGrant = (r: Row) => {
    setGrantFor(r);
    setGrant({ planId: plans[0]?.id || "", days: "30", note: "" });
  };

  const submitGrant = async () => {
    if (!grantFor) return;
    const ok = await post({
      action: "grant",
      restaurantId: grantFor.id,
      planId: grant.planId,
      days: parseInt(grant.days) || 0,
      note: grant.note || undefined,
    });
    if (ok) {
      setGrantFor(null);
      load();
    }
  };

  const revoke = async (r: Row) => {
    if (!r.plan || !(await confirmDialog(`End the current plan for "${r.name}" now? They will lose access immediately.`))) return;
    if (await post({ action: "revoke", subscriptionId: r.plan.id })) load();
  };

  if (loading) return <p className="text-gray-500 py-20 text-center">Loading restaurants...</p>;

  const counts = rows.reduce<Record<string, number>>((a, r) => ((a[r.status] = (a[r.status] || 0) + 1), a), {});

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3 mb-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Restaurants</h1>
          <p className="text-sm text-gray-500">{rows.length} registered</p>
        </div>
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search name, city, owner email or phone"
          className="w-full sm:w-80 px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#1E6FD9]"
        />
      </div>

      <div className="flex flex-wrap gap-2 mb-4">
        {(["ALL", "ACTIVE", "EXPIRED", "NEVER", "FREE_ACCOUNT"] as const).map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`px-3 py-1.5 rounded-lg text-sm font-medium ${filter === f ? "bg-[#1E6FD9] text-white" : "bg-white border text-gray-600"}`}
          >
            {f === "ALL" ? `All (${rows.length})` : `${STATUS[f].label} (${counts[f] || 0})`}
          </button>
        ))}
      </div>

      <div className="bg-white rounded-xl border overflow-x-auto">
        <table className="w-full min-w-[900px]">
          <thead className="bg-gray-50 border-b">
            <tr>
              {["Restaurant", "Owner", "Registered", "Plan", "Valid till", "Orders", ""].map((h) => (
                <th key={h} className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y">
            {shown.map((r) => {
              const left = r.validTill ? daysLeft(r.validTill) : null;
              return (
                <tr key={r.id} className="align-top">
                  <td className="px-4 py-3">
                    <p className="font-semibold text-gray-900">{r.name}</p>
                    <p className="text-xs text-gray-500">{r.city || "—"} · /{r.slug}</p>
                  </td>
                  <td className="px-4 py-3 text-sm">
                    {r.owners.map((o) => (
                      <div key={o.email}>
                        <p className="text-gray-900">{o.name}</p>
                        <p className="text-xs text-gray-500">{o.email}{o.phone ? ` · ${o.phone}` : ""}</p>
                      </div>
                    ))}
                  </td>
                  <td className="px-4 py-3 text-sm text-gray-600">{fmt(r.createdAt)}</td>
                  <td className="px-4 py-3">
                    <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${STATUS[r.status].color}`}>{STATUS[r.status].label}</span>
                    {r.plan && (
                      <p className="text-xs text-gray-500 mt-1">
                        {r.plan.name}{r.plan.source === "ADMIN_GRANT" ? " · free (admin)" : r.plan.source === "TRIAL_CODE" ? " · trial code" : ""}
                      </p>
                    )}
                  </td>
                  <td className="px-4 py-3 text-sm">
                    {r.status === "FREE_ACCOUNT" ? (
                      <span className="text-gray-500">Always</span>
                    ) : r.validTill ? (
                      <>
                        <p className="text-gray-900">{fmt(r.validTill)}</p>
                        {left !== null && (
                          <p className={`text-xs ${left < 0 ? "text-red-600" : left <= 7 ? "text-amber-600" : "text-gray-500"}`}>
                            {left < 0 ? `${-left} days ago` : `${left} days left`}
                          </p>
                        )}
                      </>
                    ) : (
                      <span className="text-gray-400">—</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-sm text-gray-600">{r.orders}</td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    <button onClick={() => openGrant(r)} className="text-sm font-medium text-[#1E6FD9] hover:underline mr-3">
                      <Gift className="w-4 h-4" aria-hidden="true" /> Give free plan
                    </button>
                    {r.plan && (
                      <button onClick={() => revoke(r)} className="text-sm text-red-500 hover:underline">
                        End plan
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
            {shown.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-gray-500">No restaurants match.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {grantFor && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl p-6 max-w-md w-full">
            <h2 className="text-lg font-bold text-gray-900 mb-1">Give free plan</h2>
            <p className="text-sm text-gray-500 mb-4">
              {grantFor.name}
              {grantFor.validTill && grantFor.status === "ACTIVE" && ` — days are added after ${fmt(grantFor.validTill)}`}
            </p>
            <label className="block text-xs text-gray-500 mb-1">Plan</label>
            <select value={grant.planId} onChange={(e) => setGrant({ ...grant, planId: e.target.value })} className="w-full px-3 py-2 border rounded-lg text-sm mb-3">
              {plans.map((p) => (
                <option key={p.id} value={p.id}>{p.displayName}</option>
              ))}
            </select>
            <label className="block text-xs text-gray-500 mb-1">Free for</label>
            <div className="flex flex-wrap gap-2 mb-2">
              {[["30", "30 days"], ["90", "3 months"], ["180", "6 months"], ["365", "1 year"]].map(([v, l]) => (
                <button
                  key={v}
                  onClick={() => setGrant({ ...grant, days: v })}
                  className={`px-3 py-1.5 rounded-lg text-sm border ${grant.days === v ? "bg-[#1E6FD9] border-[#1E6FD9] text-white" : "bg-white"}`}
                >
                  {l}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2 mb-3">
              <input type="number" min={1} max={3650} value={grant.days} onChange={(e) => setGrant({ ...grant, days: e.target.value })} className="w-28 px-3 py-2 border rounded-lg text-sm" />
              <span className="text-sm text-gray-500">days (custom)</span>
            </div>
            <label className="block text-xs text-gray-500 mb-1">Note (optional)</label>
            <input value={grant.note} onChange={(e) => setGrant({ ...grant, note: e.target.value })} placeholder="e.g. Launch offer, friend, demo" className="w-full px-3 py-2 border rounded-lg text-sm mb-5" />
            <div className="flex gap-2">
              <button onClick={submitGrant} disabled={saving || !grant.planId} className="flex-1 py-2.5 bg-[#1E6FD9] hover:bg-[#1558B0] disabled:bg-[#9CC4F0] text-white font-semibold rounded-lg">
                {saving ? "Saving..." : `Give ${grant.days || 0} days free`}
              </button>
              <button onClick={() => setGrantFor(null)} className="px-4 py-2.5 bg-gray-100 rounded-lg">Cancel</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
