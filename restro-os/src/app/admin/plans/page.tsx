"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { confirmDialog } from "@/components/dialogs";

type Product = "RESTAURANT" | "HOTEL" | "BILLIARD" | "GYM";

interface AdminPlan {
  id: string;
  product: Product;
  displayName: string;
  description: string | null;
  price: number;
  duration: number;
  isActive: boolean;
  sortOrder: number;
  features: string[];
  offerPrice: number | null;
  offerLabel: string | null;
  offerEndsAt: string | null;
  activeSubscribers: number;
}

// Form ki values — sab text, save pe number banate hain
interface PlanForm {
  displayName: string;
  description: string;
  price: string;
  duration: string;
  sortOrder: string;
  features: string;
  isActive: boolean;
  offerOn: boolean;
  offerPrice: string;
  offerLabel: string;
  offerEndsAt: string; // YYYY-MM-DD
}

const input = "w-full px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#1E6FD9]";
const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;
const fmt = (d: string) =>
  new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
// Date (IST) → us din raat 11:59 tak
const endOfDayIst = (d: string) => new Date(`${d}T23:59:59+05:30`).toISOString();
const istDate = (iso: string) => new Date(new Date(iso).getTime() + 5.5 * 3600000).toISOString().slice(0, 10);

const DURATIONS = [
  { days: 30, label: "1 month" },
  { days: 90, label: "3 months" },
  { days: 180, label: "6 months" },
  { days: 365, label: "1 year" },
];

const emptyForm = (sortOrder: number): PlanForm => ({
  displayName: "",
  description: "",
  price: "",
  duration: "30",
  sortOrder: String(sortOrder),
  features: "",
  isActive: true,
  offerOn: false,
  offerPrice: "",
  offerLabel: "",
  offerEndsAt: "",
});

const toForm = (p: AdminPlan): PlanForm => ({
  displayName: p.displayName,
  description: p.description ?? "",
  price: String(p.price),
  duration: String(p.duration),
  sortOrder: String(p.sortOrder),
  features: p.features.join("\n"),
  isActive: p.isActive,
  offerOn: p.offerPrice != null,
  offerPrice: p.offerPrice != null ? String(p.offerPrice) : "",
  offerLabel: p.offerLabel ?? "",
  offerEndsAt: p.offerEndsAt ? istDate(p.offerEndsAt) : "",
});

function offerState(p: AdminPlan) {
  if (p.offerPrice == null) return null;
  if (p.offerEndsAt && new Date(p.offerEndsAt) < new Date()) return { live: false, text: `Offer ended ${fmt(p.offerEndsAt)}` };
  return { live: true, text: `${p.offerLabel || "Offer"}: ${inr(p.offerPrice)}${p.offerEndsAt ? ` till ${fmt(p.offerEndsAt)}` : ""}` };
}

// Plans — restaurant aur hotel ke alag; price, din, features, sale offer sab yahin se
export default function AdminPlans() {
  const [plans, setPlans] = useState<AdminPlan[]>([]);
  const [product, setProduct] = useState<Product>("RESTAURANT");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  // null = form band; "new" = naya plan; warna plan id
  const [editing, setEditing] = useState<string | null>(null);
  const [form, setForm] = useState<PlanForm>(emptyForm(1));

  const load = useCallback(async () => {
    try {
      const j = await (await fetch("/api/admin/plan-settings")).json();
      if (j.success) setPlans(j.data.plans);
      else toast.error(j.error);
    } catch {
      toast.error("Could not load plans");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const list = plans.filter((p) => p.product === product);

  const openNew = () => {
    setEditing("new");
    setForm(emptyForm(list.length ? Math.max(...list.map((p) => p.sortOrder)) + 1 : 1));
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const price = Number(form.price);
    const offerPrice = form.offerOn ? Number(form.offerPrice) : null;
    if (!(price >= 1)) return toast.error("Enter the price");
    if (form.offerOn && !(offerPrice! >= 1 && offerPrice! < price)) return toast.error("Offer price must be less than the normal price");
    if (editing !== "new") {
      const old = plans.find((p) => p.id === editing);
      if (old && old.isActive && !form.isActive && old.activeSubscribers > 0) {
        const ok = await confirmDialog(
          `Hide ${old.displayName}? New customers won't see it. The ${old.activeSubscribers} business(es) already on it keep their plan till it ends.`,
          { confirmLabel: "Hide plan" }
        );
        if (!ok) return;
      }
    }
    setSaving(true);
    try {
      const plan = {
        product,
        displayName: form.displayName,
        description: form.description || null,
        price,
        duration: parseInt(form.duration) || 30,
        sortOrder: parseInt(form.sortOrder) || 0,
        features: form.features.split("\n").map((f) => f.trim()).filter(Boolean),
        isActive: form.isActive,
        offerPrice,
        offerLabel: form.offerOn ? form.offerLabel || null : null,
        offerEndsAt: form.offerOn && form.offerEndsAt ? endOfDayIst(form.offerEndsAt) : null,
      };
      const j = await (
        await fetch("/api/admin/plan-settings", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(editing === "new" ? { action: "create", plan } : { action: "update", planId: editing, plan }),
        })
      ).json();
      if (!j.success) return toast.error(j.error);
      toast.success(editing === "new" ? "Plan created" : "Plan saved — the website shows it now");
      setEditing(null);
      load();
    } catch {
      toast.error("Network problem — please try again");
    } finally {
      setSaving(false);
    }
  };

  const set = <K extends keyof PlanForm>(k: K, v: PlanForm[K]) => setForm((f) => ({ ...f, [k]: v }));

  return (
    <div className="max-w-4xl">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 mb-1">Plans</h1>
          <p className="text-sm text-gray-500">
            Prices, plan length and sale offers. Changes show on the website and the Subscribe page right away. Businesses
            already on a plan keep what they paid for.
          </p>
        </div>
        <button onClick={openNew} className="px-4 py-2.5 bg-[#1E6FD9] hover:bg-[#1558B0] text-white font-semibold rounded-lg text-sm">
          + New plan
        </button>
      </div>

      <div role="tablist" className="inline-flex rounded-lg bg-gray-100 p-1 mb-5">
        {(["RESTAURANT", "HOTEL", "BILLIARD", "GYM"] as Product[]).map((p) => (
          <button
            key={p}
            role="tab"
            aria-selected={product === p}
            onClick={() => {
              setProduct(p);
              setEditing(null);
            }}
            className={`px-4 py-2 text-sm font-medium rounded-md ${product === p ? "bg-white shadow text-gray-900" : "text-gray-600"}`}
          >
            {p === "RESTAURANT" ? "Restaurant plans" : p === "HOTEL" ? "Hotel plans" : p === "GYM" ? "Gym plans" : "Billiard plans"}
          </button>
        ))}
      </div>

      {editing && (
        <form onSubmit={save} className="bg-white rounded-xl border-2 border-[#1E6FD9] p-5 mb-6 space-y-4">
          <h2 className="font-semibold text-gray-900">
            {editing === "new" ? `New ${product === "RESTAURANT" ? "restaurant" : product === "HOTEL" ? "hotel" : product === "GYM" ? "gym" : "billiard"} plan` : "Edit plan"}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="text-sm">
              <span className="block text-gray-600 mb-1">Plan name</span>
              <input required value={form.displayName} onChange={(e) => set("displayName", e.target.value)} maxLength={60} placeholder="e.g. Monthly Plan" className={input} />
            </label>
            <label className="text-sm">
              <span className="block text-gray-600 mb-1">Price (₹, incl. tax)</span>
              <input required type="number" min={1} step="1" value={form.price} onChange={(e) => set("price", e.target.value)} className={input} />
            </label>
            <div className="text-sm">
              <span className="block text-gray-600 mb-1">Plan length (days)</span>
              <div className="flex gap-2">
                <input required type="number" min={1} max={3650} value={form.duration} onChange={(e) => set("duration", e.target.value)} className={`${input} w-24`} />
                <div className="flex flex-wrap gap-1">
                  {DURATIONS.map((d) => (
                    <button
                      key={d.days}
                      type="button"
                      onClick={() => set("duration", String(d.days))}
                      className={`px-2.5 py-1 rounded-md text-xs border ${form.duration === String(d.days) ? "bg-[#1E6FD9] text-white border-[#1E6FD9]" : "bg-white text-gray-700"}`}
                    >
                      {d.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <label className="text-sm">
              <span className="block text-gray-600 mb-1">Position on website (1 = first)</span>
              <input type="number" min={0} value={form.sortOrder} onChange={(e) => set("sortOrder", e.target.value)} className={input} />
            </label>
          </div>
          <label className="text-sm block">
            <span className="block text-gray-600 mb-1">Short line under the name (optional)</span>
            <input value={form.description} onChange={(e) => set("description", e.target.value)} maxLength={160} placeholder="e.g. Best value — pay once for the whole year." className={input} />
          </label>
          <label className="text-sm block">
            <span className="block text-gray-600 mb-1">Features on the card (optional, one per line)</span>
            <textarea value={form.features} onChange={(e) => set("features", e.target.value)} rows={3} placeholder={"Free setup help\nPriority WhatsApp support"} className={input} />
          </label>

          {/* Sale offer */}
          <div className="rounded-lg border border-orange-200 bg-orange-50/50 p-4 space-y-3">
            <label className="flex items-center gap-2 text-sm font-semibold text-gray-900">
              <input type="checkbox" checked={form.offerOn} onChange={(e) => set("offerOn", e.target.checked)} className="w-4 h-4" />
              Run a sale offer on this plan
            </label>
            {form.offerOn && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="text-sm">
                  <span className="block text-gray-600 mb-1">Offer price (₹)</span>
                  <input required type="number" min={1} value={form.offerPrice} onChange={(e) => set("offerPrice", e.target.value)} className={input} />
                </label>
                <label className="text-sm">
                  <span className="block text-gray-600 mb-1">Offer name</span>
                  <input value={form.offerLabel} onChange={(e) => set("offerLabel", e.target.value)} maxLength={40} placeholder="e.g. Diwali Offer" className={input} />
                </label>
                <label className="text-sm">
                  <span className="block text-gray-600 mb-1">Ends on (optional)</span>
                  <input type="date" value={form.offerEndsAt} onChange={(e) => set("offerEndsAt", e.target.value)} className={input} />
                </label>
                {Number(form.price) > 0 && Number(form.offerPrice) > 0 && Number(form.offerPrice) < Number(form.price) && (
                  <p className="sm:col-span-3 text-xs text-gray-600">
                    Website shows <s>{inr(Number(form.price))}</s> <b>{inr(Number(form.offerPrice))}</b> —{" "}
                    {Math.round((1 - Number(form.offerPrice) / Number(form.price)) * 100)}% off
                    {form.offerEndsAt ? `, back to ${inr(Number(form.price))} after ${fmt(endOfDayIst(form.offerEndsAt))}` : " until you turn it off"}.
                  </p>
                )}
              </div>
            )}
          </div>

          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={form.isActive} onChange={(e) => set("isActive", e.target.checked)} className="w-4 h-4" />
            Show this plan to customers
          </label>

          <div className="flex gap-2">
            <button type="submit" disabled={saving} className="px-5 py-2.5 bg-[#1E6FD9] hover:bg-[#1558B0] disabled:bg-[#9CC4F0] text-white font-semibold rounded-lg text-sm">
              {saving ? "Saving…" : "Save plan"}
            </button>
            <button type="button" onClick={() => setEditing(null)} className="px-4 py-2.5 bg-gray-100 rounded-lg text-sm">
              Cancel
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <p className="text-sm text-gray-500">Loading…</p>
      ) : list.length === 0 ? (
        <p className="bg-white rounded-xl border p-6 text-sm text-gray-500">No plans yet. Click “New plan” to add one.</p>
      ) : (
        <div className="space-y-3">
          {list.map((p) => {
            const offer = offerState(p);
            return (
              <div key={p.id} className={`bg-white rounded-xl border p-5 ${p.isActive ? "" : "opacity-60"}`}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-lg text-gray-900">{p.displayName}</span>
                      {!p.isActive && <span className="text-xs px-2 py-0.5 rounded-full bg-gray-100 text-gray-600">Hidden</span>}
                      {offer && (
                        <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${offer.live ? "bg-orange-100 text-orange-800" : "bg-gray-100 text-gray-500"}`}>
                          {offer.text}
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-gray-700 mt-1">
                      {offer?.live ? (
                        <>
                          <s className="text-gray-400">{inr(p.price)}</s> <b>{inr(p.offerPrice!)}</b>
                        </>
                      ) : (
                        <b>{inr(p.price)}</b>
                      )}{" "}
                      for {p.duration} days · position {p.sortOrder} · {p.activeSubscribers} active now
                    </p>
                    {p.description && <p className="text-xs text-gray-500 mt-1">{p.description}</p>}
                    {p.features.length > 0 && <p className="text-xs text-gray-500 mt-1">Features: {p.features.join(" · ")}</p>}
                  </div>
                  <button
                    onClick={() => {
                      setEditing(p.id);
                      setForm(toForm(p));
                      window.scrollTo({ top: 0, behavior: "smooth" });
                    }}
                    className="text-sm px-3 py-2 rounded-lg bg-[#E8F3FE] text-[#1558B0] font-medium"
                  >
                    Edit
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
