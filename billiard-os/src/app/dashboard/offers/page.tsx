"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { BadgePercent, Pencil, Plus, Trash2, X } from "lucide-react";
import { confirmDialog } from "@/components/dialogs";
import { PageSkeleton } from "../page-skeleton";
import { peekCache, putCache } from "@/lib/page-cache";
import { SendOffer } from "./send-offer";
import { WhatsAppIcon } from "@/components/landing/SocialButtons";
import { DAY_SHORT, isOfferLive, offerValueLabel, offerWhenLabel, type OfferRule } from "@/lib/offers";

interface Offer extends OfferRule {
  usage: { orders: number; discount: number; sales: number };
}
interface Category {
  id: string;
  name: string;
  items: { id: string; name: string }[];
}

const inr = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;
const input = "w-full h-11 px-3 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#1E6FD9]";
const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];

const emptyForm = {
  id: "",
  name: "",
  discountType: "PERCENT" as "PERCENT" | "FLAT",
  value: "",
  maxDiscount: "",
  scope: "ALL" as "ALL" | "CATEGORY" | "ITEMS",
  categoryIds: [] as string[],
  itemIds: [] as string[],
  days: ALL_DAYS,
  timed: false,
  startTime: "15:00",
  endTime: "17:00",
  dated: false,
  startDate: "",
  endDate: "",
  minBill: "",
};
type Form = typeof emptyForm;

// Tayaar namune — owner ek tap mein shuru kare, phir badle
const TEMPLATES: { label: string; form: Partial<Form> }[] = [
  { label: "Happy Hour (3–5 PM, 10% off)", form: { name: "Happy Hour", value: "10", days: [1, 2, 3, 4, 5], timed: true, startTime: "15:00", endTime: "17:00" } },
  { label: "Weekend 15% off", form: { name: "Weekend Special", value: "15", days: [0, 6], maxDiscount: "150" } },
  { label: "₹50 off on ₹500+", form: { name: "Big Bill Saver", discountType: "FLAT", value: "50", minBill: "500" } },
];

function toForm(o: Offer): Form {
  return {
    id: o.id,
    name: o.name,
    discountType: o.discountType,
    value: String(o.value),
    maxDiscount: o.maxDiscount ? String(o.maxDiscount) : "",
    scope: o.scope,
    categoryIds: o.categoryIds,
    itemIds: o.itemIds,
    days: o.days,
    timed: !!(o.startTime && o.endTime),
    startTime: o.startTime ?? "15:00",
    endTime: o.endTime ?? "17:00",
    dated: !!(o.startDate || o.endDate),
    startDate: o.startDate ?? "",
    endDate: o.endDate ?? "",
    minBill: o.minBill ? String(o.minBill) : "",
  };
}

// Offers — owner khud banaye, badle, chalu/band kare
export default function OffersPage() {
  // Pichhli baar ka data (isi tab mein) — page turant dikhe, naya peeche se aa jaata hai
  const cached = peekCache<{ offers: Offer[]; categories: Category[] }>("offers");
  const [offers, setOffers] = useState<Offer[]>(cached?.offers ?? []);
  const [categories, setCategories] = useState<Category[]>(cached?.categories ?? []);
  const [loading, setLoading] = useState(!cached);
  const [form, setForm] = useState<Form | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  // "Send to customers" — kaunsa offer
  const [sending, setSending] = useState<Offer | null>(null);

  const load = useCallback(async () => {
    try {
      const j = await (await fetch("/billiard/api/offers")).json();
      if (j.success) {
        setOffers(j.data.offers);
        setCategories(j.data.categories);
        putCache("offers", { offers: j.data.offers, categories: j.data.categories });
      } else toast.error(j.error);
    } catch {
      toast.error("Could not load offers");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => (f ? { ...f, [k]: v } : f));
  const toggleIn = (k: "days" | "categoryIds" | "itemIds", id: never) =>
    setForm((f) => {
      if (!f) return f;
      const list = f[k] as unknown[];
      return { ...f, [k]: list.includes(id) ? list.filter((x) => x !== id) : [...list, id] };
    });

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    setError("");
    setSaving(true);
    const body = {
      ...(form.id ? { id: form.id } : {}),
      name: form.name,
      discountType: form.discountType,
      value: form.value,
      maxDiscount: form.discountType === "PERCENT" && form.maxDiscount ? form.maxDiscount : null,
      scope: form.scope,
      categoryIds: form.scope === "CATEGORY" ? form.categoryIds : [],
      itemIds: form.scope === "ITEMS" ? form.itemIds : [],
      days: form.days,
      startTime: form.timed ? form.startTime : null,
      endTime: form.timed ? form.endTime : null,
      startDate: form.dated && form.startDate ? form.startDate : null,
      endDate: form.dated && form.endDate ? form.endDate : null,
      minBill: form.minBill ? form.minBill : null,
      isActive: form.id ? offers.find((o) => o.id === form.id)?.isActive ?? true : true,
    };
    try {
      const j = await (await fetch("/billiard/api/offers", { method: form.id ? "PATCH" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })).json();
      if (!j.success) setError(j.error || "Could not save");
      else {
        toast.success(form.id ? "Offer updated" : "Offer created — guests see it on the QR menu");
        setForm(null);
        load();
      }
    } catch {
      setError("Network problem — please try again");
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (o: Offer) => {
    setOffers((list) => list.map((x) => (x.id === o.id ? { ...x, isActive: !o.isActive } : x)));
    try {
      const j = await (await fetch("/billiard/api/offers", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: o.id, isActive: !o.isActive }) })).json();
      if (!j.success) throw new Error(j.error);
      toast.success(o.isActive ? "Offer turned off" : "Offer turned on");
    } catch {
      toast.error("Could not update");
      load();
    }
  };

  const remove = async (o: Offer) => {
    if (!(await confirmDialog(`Delete the offer "${o.name}"?`, { confirmLabel: "Delete", danger: true }))) return;
    try {
      const j = await (await fetch(`/billiard/api/offers?id=${o.id}`, { method: "DELETE" })).json();
      if (!j.success) throw new Error(j.error);
      toast.success("Offer deleted");
      load();
    } catch {
      toast.error("Could not delete");
    }
  };

  if (loading) return <PageSkeleton />;

  const targetLabel = (o: OfferRule) =>
    o.scope === "ALL"
      ? "Whole bill"
      : o.scope === "CATEGORY"
        ? categories.filter((c) => o.categoryIds.includes(c.id)).map((c) => c.name).join(", ") || "—"
        : `${o.itemIds.length} dish${o.itemIds.length === 1 ? "" : "es"}`;

  return (
    <div className="max-w-4xl">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-5">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <BadgePercent className="w-6 h-6 text-orange-500" aria-hidden="true" /> Offers
          </h1>
          <p className="text-gray-500">Discounts that apply automatically on QR orders — by day, time or date.</p>
        </div>
        <button onClick={() => { setError(""); setForm({ ...emptyForm }); }} className="h-11 px-4 rounded-lg bg-[#1E6FD9] hover:bg-[#1558B0] text-white font-semibold flex items-center gap-2">
          <Plus className="w-4 h-4" aria-hidden="true" /> New offer
        </button>
      </div>

      {offers.length === 0 ? (
        <div className="bg-white rounded-xl border p-6 text-center">
          <p className="font-semibold text-gray-900">No offers yet</p>
          <p className="text-sm text-gray-500 mt-1 mb-4">Start with a ready template and change anything you like.</p>
          <div className="flex flex-wrap justify-center gap-2">
            {TEMPLATES.map((t) => (
              <button key={t.label} onClick={() => { setError(""); setForm({ ...emptyForm, ...t.form }); }} className="h-10 px-4 rounded-full border border-orange-200 bg-orange-50 text-orange-800 text-sm font-semibold hover:bg-orange-100">
                {t.label}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="grid gap-3">
          {offers.map((o) => {
            const live = isOfferLive(o);
            return (
              <div key={o.id} className={`bg-white rounded-xl border p-4 sm:p-5 ${o.isActive ? "" : "opacity-70"}`}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-bold text-gray-900">{o.name}</p>
                      <span className="text-xs font-bold text-orange-800 bg-orange-100 rounded-full px-2 py-0.5">{offerValueLabel(o)}</span>
                      {o.isActive && live && <span className="text-xs font-bold text-emerald-700 bg-emerald-100 rounded-full px-2 py-0.5">● Live now</span>}
                      {!o.isActive && <span className="text-xs font-semibold text-gray-600 bg-gray-100 rounded-full px-2 py-0.5">Off</span>}
                    </div>
                    <p className="text-sm text-gray-600 mt-1">
                      {offerWhenLabel(o)} · {targetLabel(o)}
                      {o.minBill ? ` · Min bill ₹${o.minBill}` : ""}
                      {o.maxDiscount ? ` · Max ₹${o.maxDiscount}` : ""}
                    </p>
                    <button onClick={() => setSending(o)} className="mt-2 h-9 px-3 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-800 text-sm font-semibold inline-flex items-center gap-1.5">
                      <WhatsAppIcon className="w-4 h-4" /> Send to customers
                    </button>
                    <p className="text-xs text-gray-500 mt-1">
                      Last 30 days: {o.usage.orders} order{o.usage.orders === 1 ? "" : "s"} · {inr(o.usage.sales)} sales · {inr(o.usage.discount)} given as discount
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => toggleActive(o)}
                      role="switch"
                      aria-checked={o.isActive}
                      aria-label={o.isActive ? "Turn offer off" : "Turn offer on"}
                      className={`relative w-12 h-7 rounded-full transition ${o.isActive ? "bg-emerald-500" : "bg-gray-300"}`}
                    >
                      <span className={`absolute top-1 w-5 h-5 rounded-full bg-white shadow transition-all ${o.isActive ? "left-6" : "left-1"}`} />
                    </button>
                    <button onClick={() => { setError(""); setForm(toForm(o)); }} aria-label="Edit offer" className="w-10 h-10 rounded-lg border flex items-center justify-center text-gray-600 hover:bg-gray-50">
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button onClick={() => remove(o)} aria-label="Delete offer" className="w-10 h-10 rounded-lg border flex items-center justify-center text-red-600 hover:bg-red-50">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {sending && <SendOffer offer={sending} onClose={() => setSending(null)} />}

      {form && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center" onClick={() => setForm(null)}>
          <form onSubmit={save} onClick={(e) => e.stopPropagation()} className="bg-white w-full sm:max-w-lg max-h-[92vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl p-5 sm:p-6 grid gap-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold">{form.id ? "Edit offer" : "New offer"}</h2>
              <button type="button" onClick={() => setForm(null)} aria-label="Close" className="w-11 h-11 rounded-xl flex items-center justify-center text-gray-500 hover:bg-gray-100">
                <X className="w-6 h-6" />
              </button>
            </div>

            <label className="grid gap-1 text-sm font-medium">
              Offer name (guests see this)
              <input value={form.name} onChange={(e) => set("name", e.target.value)} maxLength={60} placeholder="Happy Hour" className={input} />
            </label>

            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-1 text-sm font-medium">
                Discount
                <div className="flex rounded-lg border border-gray-300 overflow-hidden h-11">
                  {(["PERCENT", "FLAT"] as const).map((t) => (
                    <button key={t} type="button" onClick={() => set("discountType", t)} className={`flex-1 text-sm font-semibold ${form.discountType === t ? "bg-[#1E6FD9] text-white" : "bg-white text-gray-700"}`}>
                      {t === "PERCENT" ? "% off" : "₹ off"}
                    </button>
                  ))}
                </div>
              </div>
              <label className="grid gap-1 text-sm font-medium">
                {form.discountType === "PERCENT" ? "Percent" : "Amount (₹)"}
                <input type="number" inputMode="decimal" min={1} value={form.value} onChange={(e) => set("value", e.target.value)} placeholder={form.discountType === "PERCENT" ? "10" : "50"} className={input} />
              </label>
            </div>
            {form.discountType === "PERCENT" && (
              <label className="grid gap-1 text-sm font-medium">
                Max discount per order (₹, optional)
                <input type="number" inputMode="decimal" min={1} value={form.maxDiscount} onChange={(e) => set("maxDiscount", e.target.value)} placeholder="No limit" className={input} />
              </label>
            )}

            <div className="grid gap-2 text-sm font-medium">
              Applies to
              <div className="grid grid-cols-3 gap-2">
                {([["ALL", "Whole bill"], ["CATEGORY", "Categories"], ["ITEMS", "Dishes"]] as const).map(([v, l]) => (
                  <button key={v} type="button" onClick={() => set("scope", v)} className={`h-10 rounded-lg border text-sm font-semibold ${form.scope === v ? "bg-[#E8F3FE] border-[#1E6FD9] text-[#1558B0]" : "bg-white text-gray-700"}`}>
                    {l}
                  </button>
                ))}
              </div>
              {form.scope === "CATEGORY" && (
                <div className="flex flex-wrap gap-2">
                  {categories.map((c) => (
                    <button key={c.id} type="button" onClick={() => toggleIn("categoryIds", c.id as never)} className={`h-9 px-3 rounded-full border text-sm ${form.categoryIds.includes(c.id) ? "bg-orange-500 border-orange-500 text-white" : "bg-white text-gray-700"}`}>
                      {c.name}
                    </button>
                  ))}
                </div>
              )}
              {form.scope === "ITEMS" && (
                <div className="max-h-48 overflow-y-auto border rounded-lg p-2 grid gap-2">
                  {categories.map((c) => (
                    <div key={c.id}>
                      <p className="text-xs font-semibold text-gray-500 uppercase mb-1">{c.name}</p>
                      <div className="flex flex-wrap gap-1.5">
                        {c.items.map((i) => (
                          <button key={i.id} type="button" onClick={() => toggleIn("itemIds", i.id as never)} className={`h-8 px-3 rounded-full border text-xs ${form.itemIds.includes(i.id) ? "bg-orange-500 border-orange-500 text-white" : "bg-white text-gray-700"}`}>
                            {i.name}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="grid gap-2 text-sm font-medium">
              Days
              <div className="flex flex-wrap gap-1.5">
                {ALL_DAYS.map((d) => (
                  <button key={d} type="button" onClick={() => toggleIn("days", d as never)} className={`w-11 h-10 rounded-lg border text-sm font-semibold ${form.days.includes(d) ? "bg-[#1E6FD9] border-[#1E6FD9] text-white" : "bg-white text-gray-600"}`}>
                    {DAY_SHORT[d]}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid gap-2 text-sm">
              <label className="flex items-center gap-2 font-medium">
                <input type="checkbox" checked={form.timed} onChange={(e) => set("timed", e.target.checked)} className="w-4 h-4" /> Only at certain times
              </label>
              {form.timed && (
                <div className="grid grid-cols-2 gap-3">
                  <label className="grid gap-1">From<input type="time" value={form.startTime} onChange={(e) => set("startTime", e.target.value)} className={input} /></label>
                  <label className="grid gap-1">To<input type="time" value={form.endTime} onChange={(e) => set("endTime", e.target.value)} className={input} /></label>
                </div>
              )}
              <label className="flex items-center gap-2 font-medium mt-1">
                <input type="checkbox" checked={form.dated} onChange={(e) => set("dated", e.target.checked)} className="w-4 h-4" /> Only between dates (festival, opening week…)
              </label>
              {form.dated && (
                <div className="grid grid-cols-2 gap-3">
                  <label className="grid gap-1">Start<input type="date" value={form.startDate} onChange={(e) => set("startDate", e.target.value)} className={input} /></label>
                  <label className="grid gap-1">End<input type="date" value={form.endDate} onChange={(e) => set("endDate", e.target.value)} className={input} /></label>
                </div>
              )}
            </div>

            <label className="grid gap-1 text-sm font-medium">
              Minimum order amount (₹, optional)
              <input type="number" inputMode="decimal" min={1} value={form.minBill} onChange={(e) => set("minBill", e.target.value)} placeholder="Any amount" className={input} />
            </label>

            {error && <p className="text-sm text-red-600" role="alert">{error}</p>}
            <button type="submit" disabled={saving} className="h-12 rounded-xl bg-[#1E6FD9] hover:bg-[#1558B0] disabled:opacity-60 text-white font-semibold">
              {saving ? "Saving…" : form.id ? "Save changes" : "Create offer"}
            </button>
            <p className="text-xs text-gray-500 -mt-2">If more than one offer applies, the guest gets the one that saves the most.</p>
          </form>
        </div>
      )}
    </div>
  );
}
