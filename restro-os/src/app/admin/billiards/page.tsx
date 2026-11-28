"use client";

// BILLIARD ONLY — admin: billiard clubs ki list (game tables, games). Plan popup common (../plan-tools)
import { useCallback, useEffect, useMemo, useState } from "react";
import { Gift } from "lucide-react";
import { confirmDialog } from "@/components/dialogs";
import { GrantPlanModal, STATUS, daysLeft, fmt, postPlanAction, type PlanStatus } from "../plan-tools";

interface Row {
  id: string;
  name: string;
  city: string | null;
  phone: string | null;
  createdAt: string;
  tables: number;
  games: number;
  playing: number;
  owners: { name: string; email: string; phone: string | null }[];
  status: PlanStatus;
  validTill: string | null;
  plan: { id: string; name: string; source: string; note: string | null } | null;
}

export default function AdminBilliards() {
  const [rows, setRows] = useState<Row[]>([]);
  const [plans, setPlans] = useState<{ id: string; displayName: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"ALL" | PlanStatus>("ALL");
  const [grantFor, setGrantFor] = useState<Row | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/billiards");
      const j = await res.json();
      if (j.success) {
        setRows(j.data.clubs);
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

  const revoke = async (r: Row) => {
    if (!r.plan || !(await confirmDialog(`End the current plan for "${r.name}" now? They will lose access immediately.`))) return;
    if (await postPlanAction({ action: "revoke", subscriptionId: r.plan.id })) load();
  };

  if (loading) return <p className="text-gray-500 py-20 text-center">Loading billiard clubs...</p>;

  const counts = rows.reduce<Record<string, number>>((a, r) => ((a[r.status] = (a[r.status] || 0) + 1), a), {});

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3 mb-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Billiard clubs</h1>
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
              {["Club", "Owner", "Registered", "Plan", "Valid till", "Tables", "Games", ""].map((h) => (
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
                    <p className="text-xs text-gray-500">{r.city || "—"}{r.phone ? ` · ${r.phone}` : ""}</p>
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
                        {r.plan.name}{r.plan.source === "ADMIN_GRANT" ? " · free (admin)" : r.plan.source === "TRIAL_CODE" ? " · trial code" : r.plan.source === "FREE_TRIAL" ? " · free trial" : ""}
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
                  <td className="px-4 py-3 text-sm text-gray-600">{r.tables}</td>
                  <td className="px-4 py-3 text-sm text-gray-600">
                    {r.games}
                    {r.playing > 0 && <span className="block text-xs text-emerald-700">{r.playing} playing now</span>}
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    <button onClick={() => setGrantFor(r)} className="text-sm font-medium text-[#1E6FD9] hover:underline mr-3">
                      <Gift className="w-4 h-4 inline" aria-hidden="true" /> Give free plan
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
                <td colSpan={8} className="px-4 py-10 text-center text-gray-500">{rows.length ? "No clubs match." : "No billiard clubs registered yet."}</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {grantFor && (
        <GrantPlanModal
          business={grantFor}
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
