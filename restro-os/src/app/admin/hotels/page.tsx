"use client";

// HOTEL ONLY — admin: hotels ki list (rooms, bookings). Restaurants alag page; plan popup common (../plan-tools)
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
  rooms: number;
  bookings: number;
  inHouse: number;
  advancedBilling: boolean;
  owners: { name: string; email: string; phone: string | null }[];
  status: PlanStatus;
  validTill: string | null;
  plan: { id: string; name: string; source: string; note: string | null } | null;
}

export default function AdminHotels() {
  const [rows, setRows] = useState<Row[]>([]);
  const [plans, setPlans] = useState<{ id: string; displayName: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"ALL" | PlanStatus>("ALL");
  const [grantFor, setGrantFor] = useState<Row | null>(null);
  // Team ka demo hotel — Advanced billing pehle yahin try hota hai
  const [demoHotel, setDemoHotel] = useState<{ id: string; name: string; advancedBilling: boolean } | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/hotels");
      const j = await res.json();
      if (j.success) {
        setRows(j.data.hotels);
        setPlans(j.data.plans);
        setDemoHotel(j.data.demoHotel ?? null);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Advanced billing — tariff + meal plan alag, amenities, SAC summary, B2B bill. Band karne se purane bill nahi badalte
  const setAdvanced = async (id: string, name: string, on: boolean) => {
    if (!(await confirmDialog(on ? `Turn on Advanced billing for ${name}? Their bill changes to the new format and Settings shows new options.` : `Turn off Advanced billing for ${name}? New bills go back to the normal format.`))) return;
    const res = await fetch("/api/admin/hotels", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, advancedBilling: on }) });
    const j = await res.json().catch(() => null);
    if (!j?.success) return alertFail(j?.error);
    load();
  };
  const alertFail = (msg?: string) => setFail(msg || "Could not save. Try again.");
  const [fail, setFail] = useState("");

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

  if (loading) return <p className="text-gray-500 py-20 text-center">Loading hotels...</p>;

  const counts = rows.reduce<Record<string, number>>((a, r) => ((a[r.status] = (a[r.status] || 0) + 1), a), {});

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3 mb-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Hotels</h1>
          <p className="text-sm text-gray-500">{rows.length} registered</p>
        </div>
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search name, city, owner email or phone"
          className="w-full sm:w-80 px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#1E6FD9]"
        />
      </div>

      {fail && <p className="mb-3 text-sm text-red-600" role="alert">{fail}</p>}
      {demoHotel && (
        <div className="mb-4 bg-white border rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-sm">
          <p>
            <b>Advanced billing</b> on the team demo hotel ({demoHotel.name}):{" "}
            <span className={demoHotel.advancedBilling ? "text-green-700 font-semibold" : "text-gray-500"}>{demoHotel.advancedBilling ? "On" : "Off"}</span>
          </p>
          <button onClick={() => setAdvanced(demoHotel.id, demoHotel.name, !demoHotel.advancedBilling)} className="px-3 py-1.5 rounded-lg border font-medium text-[#1E6FD9] hover:bg-blue-50">
            {demoHotel.advancedBilling ? "Turn off" : "Turn on"}
          </button>
        </div>
      )}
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
              {["Hotel", "Owner", "Registered", "Plan", "Valid till", "Rooms", "Bookings", ""].map((h) => (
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
                  <td className="px-4 py-3 text-sm text-gray-600">{r.rooms}</td>
                  <td className="px-4 py-3 text-sm text-gray-600">
                    {r.bookings}
                    {r.inHouse > 0 && <span className="block text-xs text-blue-700">{r.inHouse} in house</span>}
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    <button onClick={() => setAdvanced(r.id, r.name, !r.advancedBilling)} className={`text-sm font-medium hover:underline mr-3 ${r.advancedBilling ? "text-green-700" : "text-gray-500"}`}>
                      Adv. billing: {r.advancedBilling ? "On" : "Off"}
                    </button>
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
                <td colSpan={8} className="px-4 py-10 text-center text-gray-500">{rows.length ? "No hotels match." : "No hotels registered yet."}</td>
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
