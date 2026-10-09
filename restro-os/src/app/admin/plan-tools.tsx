"use client";

// SHARED (restaurant + hotel) — admin: plan status badge, "Give free plan" popup aur plan band karna.
// Restaurants aur Hotels dono page yahi use karte hain; API: /api/admin/plans
import { useState } from "react";
import { toast } from "sonner";

export type PlanStatus = "ACTIVE" | "EXPIRED" | "NEVER" | "FREE_ACCOUNT";

export const STATUS: Record<PlanStatus, { label: string; color: string }> = {
  ACTIVE: { label: "Active", color: "bg-emerald-100 text-emerald-700" },
  EXPIRED: { label: "Expired", color: "bg-red-100 text-red-700" },
  NEVER: { label: "Not subscribed", color: "bg-gray-100 text-gray-600" },
  FREE_ACCOUNT: { label: "Free account", color: "bg-indigo-100 text-indigo-700" },
};

export const fmt = (d: string) => new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
export const daysLeft = (d: string) => Math.ceil((new Date(d).getTime() - Date.now()) / 86400000);

export async function postPlanAction(body: object) {
  try {
    const res = await fetch("/api/admin/plans", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const j = await res.json();
    if (!j.success) toast.error(j.error);
    return !!j.success;
  } catch {
    toast.error("Something went wrong");
    return false;
  }
}

export function GrantPlanModal({
  business,
  plans,
  onClose,
  onDone,
}: {
  business: { id: string; name: string; status: PlanStatus; validTill: string | null };
  plans: { id: string; displayName: string }[];
  onClose: () => void;
  onDone: () => void;
}) {
  const [grant, setGrant] = useState({ planId: plans[0]?.id || "", days: "30", note: "" });
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    setSaving(true);
    const ok = await postPlanAction({
      action: "grant",
      restaurantId: business.id,
      planId: grant.planId,
      days: parseInt(grant.days) || 0,
      note: grant.note || undefined,
    });
    setSaving(false);
    if (ok) onDone();
  };

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl p-6 max-w-md w-full">
        <h2 className="text-lg font-bold text-gray-900 mb-1">Give free plan</h2>
        <p className="text-sm text-gray-500 mb-4">
          {business.name}
          {business.validTill && business.status === "ACTIVE" && ` — days are added after ${fmt(business.validTill)}`}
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
          <button onClick={submit} disabled={saving || !grant.planId} className="flex-1 py-2.5 bg-[#1E6FD9] hover:bg-[#1558B0] disabled:bg-[#9CC4F0] text-white font-semibold rounded-lg">
            {saving ? "Saving..." : `Give ${grant.days || 0} days free`}
          </button>
          <button onClick={onClose} className="px-4 py-2.5 bg-gray-100 rounded-lg">Cancel</button>
        </div>
      </div>
    </div>
  );
}
