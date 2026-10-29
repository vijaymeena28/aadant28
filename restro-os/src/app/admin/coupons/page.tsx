"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { confirmDialog } from "@/components/dialogs";

type Product = "RESTAURANT" | "HOTEL" | "BILLIARD" | "GYM";

interface Coupon {
  id: string;
  code: string;
  product: Product | null;
  planIds: string[];
  discountType: "PERCENT" | "FLAT";
  value: number;
  maxDiscount: number | null;
  maxUses: number | null;
  oncePerUser: boolean;
  showOnWebsite: boolean;
  bannerText: string | null;
  startsAt: string | null;
  endsAt: string | null;
  isActive: boolean;
  note: string | null;
  createdAt: string;
  usedCount: number;
  totalDiscount: number;
  uses: { name: string; email: string; amount: number; product: Product; at: string }[];
}

interface PlanOption {
  id: string;
  displayName: string;
  product: Product;
  isActive: boolean;
}

interface CouponForm {
  code: string;
  product: "" | Product; // "" = dono
  planIds: string[];
  discountType: "PERCENT" | "FLAT";
  value: string;
  maxDiscount: string;
  maxUses: string;
  oncePerUser: boolean;
  showOnWebsite: boolean;
  bannerText: string;
  startsAt: string; // YYYY-MM-DD
  endsAt: string;
  note: string;
}

const input = "w-full px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#1E6FD9]";
const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;
const fmt = (d: string) =>
  new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
const startOfDayIst = (d: string) => new Date(`${d}T00:00:00+05:30`).toISOString();
const endOfDayIst = (d: string) => new Date(`${d}T23:59:59+05:30`).toISOString();
const istDate = (iso: string) => new Date(new Date(iso).getTime() + 5.5 * 3600000).toISOString().slice(0, 10);
const productLabel = (p: Product | null) => (p === "RESTAURANT" ? "Restaurant" : p === "HOTEL" ? "Hotel" : p === "BILLIARD" ? "Billiard" : p === "GYM" ? "Gym" : "All apps");

const emptyForm: CouponForm = {
  code: "",
  product: "",
  planIds: [],
  discountType: "PERCENT",
  value: "",
  maxDiscount: "",
  maxUses: "",
  oncePerUser: true,
  showOnWebsite: false,
  bannerText: "",
  startsAt: "",
  endsAt: "",
  note: "",
};

const toForm = (c: Coupon): CouponForm => ({
  code: c.code,
  product: c.product ?? "",
  planIds: c.planIds,
  discountType: c.discountType,
  value: String(c.value),
  maxDiscount: c.maxDiscount != null ? String(c.maxDiscount) : "",
  maxUses: c.maxUses != null ? String(c.maxUses) : "",
  oncePerUser: c.oncePerUser,
  showOnWebsite: c.showOnWebsite,
  bannerText: c.bannerText ?? "",
  startsAt: c.startsAt ? istDate(c.startsAt) : "",
  endsAt: c.endsAt ? istDate(c.endsAt) : "",
  note: c.note ?? "",
});

function statusOf(c: Coupon) {
  const now = new Date();
  if (!c.isActive) return { label: "Disabled", cls: "bg-gray-100 text-gray-600" };
  if (c.endsAt && new Date(c.endsAt) < now) return { label: "Expired", cls: "bg-red-100 text-red-700" };
  if (c.startsAt && new Date(c.startsAt) > now) return { label: `Starts ${fmt(c.startsAt)}`, cls: "bg-blue-100 text-blue-700" };
  if (c.maxUses != null && c.usedCount >= c.maxUses) return { label: "Limit reached", cls: "bg-amber-100 text-amber-800" };
  return { label: "Active", cls: "bg-emerald-100 text-emerald-700" };
}

const discountText = (c: Pick<Coupon, "discountType" | "value" | "maxDiscount">) =>
  c.discountType === "PERCENT" ? `${c.value}% off${c.maxDiscount != null ? ` (max ${inr(c.maxDiscount)})` : ""}` : `${inr(c.value)} off`;

// Coupons — code banao (DIWALI30), owner Subscribe page pe daal ke plan sasta le
export default function AdminCoupons() {
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [plans, setPlans] = useState<PlanOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState<string | null>(null); // null = band, "new" = naya
  const [form, setForm] = useState<CouponForm>(emptyForm);

  const load = useCallback(async () => {
    try {
      const j = await (await fetch("/api/admin/coupons")).json();
      if (j.success) {
        setCoupons(j.data.coupons);
        setPlans(j.data.plans);
      } else toast.error(j.error);
    } catch {
      toast.error("Could not load coupons");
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
        await fetch("/api/admin/coupons", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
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

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const coupon = {
      code: form.code,
      product: form.product || null,
      planIds: form.planIds,
      discountType: form.discountType,
      value: Number(form.value),
      maxDiscount: form.discountType === "PERCENT" && form.maxDiscount ? Number(form.maxDiscount) : null,
      maxUses: form.maxUses ? parseInt(form.maxUses) : null,
      oncePerUser: form.oncePerUser,
      showOnWebsite: form.showOnWebsite,
      bannerText: form.bannerText || null,
      startsAt: form.startsAt ? startOfDayIst(form.startsAt) : null,
      endsAt: form.endsAt ? endOfDayIst(form.endsAt) : null,
      note: form.note || null,
    };
    const j = await call(editing === "new" ? { action: "create", coupon } : { action: "update", couponId: editing, coupon });
    if (j) {
      toast.success(editing === "new" ? `Coupon ${j.data.code} created` : "Coupon saved");
      setEditing(null);
    }
  };

  const toggle = async (c: Coupon) => {
    if (c.isActive && !(await confirmDialog(`Disable ${c.code}? Nobody will be able to use it. Plans already bought stay as they are.`, { confirmLabel: "Disable", danger: true }))) return;
    call({ action: "setActive", couponId: c.id, isActive: !c.isActive });
  };

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`Copied ${text}`);
    } catch {
      toast.error("Could not copy — please select it and copy by hand");
    }
  };

  const set = <K extends keyof CouponForm>(k: K, v: CouponForm[K]) => setForm((f) => ({ ...f, [k]: v }));
  // App badla toh doosre app ke chune plans hata do
  const pickProduct = (p: CouponForm["product"]) =>
    setForm((f) => ({ ...f, product: p, planIds: p ? f.planIds.filter((id) => plans.find((x) => x.id === id)?.product === p) : f.planIds }));
  const planChoices = plans.filter((p) => !form.product || p.product === form.product);
  const planName = (id: string) => {
    const p = plans.find((x) => x.id === id);
    return p ? `${p.displayName} (${productLabel(p.product)})` : "Deleted plan";
  };

  return (
    <div className="max-w-4xl">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 mb-1">Coupons</h1>
          <p className="text-sm text-gray-500">
            Create a discount code and share it. Owners enter it on their Subscribe page before paying. Usage counts only
            successful payments.
          </p>
        </div>
        <button
          onClick={() => {
            setEditing("new");
            setForm(emptyForm);
          }}
          className="px-4 py-2.5 bg-[#1E6FD9] hover:bg-[#1558B0] text-white font-semibold rounded-lg text-sm"
        >
          + New coupon
        </button>
      </div>

      {editing && (
        <form onSubmit={save} className="bg-white rounded-xl border-2 border-[#1E6FD9] p-5 mb-8 space-y-4">
          <h2 className="font-semibold text-gray-900">{editing === "new" ? "New coupon" : `Edit ${form.code}`}</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="text-sm">
              <span className="block text-gray-600 mb-1">Code</span>
              <input
                required
                value={form.code}
                onChange={(e) => set("code", e.target.value.toUpperCase().replace(/\s+/g, ""))}
                maxLength={30}
                placeholder="e.g. DIWALI30"
                className={`${input} font-mono tracking-wider`}
              />
            </label>
            <label className="text-sm">
              <span className="block text-gray-600 mb-1">Works on</span>
              <select value={form.product} onChange={(e) => pickProduct(e.target.value as CouponForm["product"])} className={input}>
                <option value="">All apps</option>
                <option value="RESTAURANT">Restaurant only</option>
                <option value="HOTEL">Hotel only</option>
                <option value="BILLIARD">Billiard only</option>
                <option value="GYM">Gym only</option>
              </select>
            </label>
            <div className="text-sm">
              <span className="block text-gray-600 mb-1">Discount</span>
              <div className="flex gap-2">
                <select value={form.discountType} onChange={(e) => set("discountType", e.target.value as CouponForm["discountType"])} className={`${input} w-28`}>
                  <option value="PERCENT">% off</option>
                  <option value="FLAT">₹ off</option>
                </select>
                <input
                  required
                  type="number"
                  min={1}
                  max={form.discountType === "PERCENT" ? 100 : undefined}
                  value={form.value}
                  onChange={(e) => set("value", e.target.value)}
                  placeholder={form.discountType === "PERCENT" ? "30" : "200"}
                  className={input}
                />
              </div>
            </div>
            {form.discountType === "PERCENT" ? (
              <label className="text-sm">
                <span className="block text-gray-600 mb-1">Max discount ₹ (optional)</span>
                <input type="number" min={1} value={form.maxDiscount} onChange={(e) => set("maxDiscount", e.target.value)} placeholder="No limit" className={input} />
              </label>
            ) : (
              <div />
            )}
            <label className="text-sm">
              <span className="block text-gray-600 mb-1">Starts on (optional)</span>
              <input type="date" value={form.startsAt} onChange={(e) => set("startsAt", e.target.value)} className={input} />
            </label>
            <label className="text-sm">
              <span className="block text-gray-600 mb-1">Ends on (optional)</span>
              <input type="date" value={form.endsAt} onChange={(e) => set("endsAt", e.target.value)} className={input} />
            </label>
            <label className="text-sm">
              <span className="block text-gray-600 mb-1">Total uses allowed (optional)</span>
              <input type="number" min={1} value={form.maxUses} onChange={(e) => set("maxUses", e.target.value)} placeholder="Unlimited" className={input} />
            </label>
            <label className="flex items-center gap-2 text-sm sm:pt-6">
              <input type="checkbox" checked={form.oncePerUser} onChange={(e) => set("oncePerUser", e.target.checked)} className="w-4 h-4" />
              One use per account
            </label>
          </div>

          {/* Website pe patti — har event (Diwali, Holi...) ke liye naam badlo */}
          <div className="rounded-lg border border-orange-200 bg-orange-50/50 p-4 space-y-3">
            <label className="flex items-center gap-2 text-sm font-semibold text-gray-900">
              <input type="checkbox" checked={form.showOnWebsite} onChange={(e) => set("showOnWebsite", e.target.checked)} className="w-4 h-4" />
              Show this offer on the website (home, pricing and hotel page)
            </label>
            {form.showOnWebsite && (
              <>
                <label className="text-sm block">
                  <span className="block text-gray-600 mb-1">Event / offer name</span>
                  <input
                    value={form.bannerText}
                    onChange={(e) => set("bannerText", e.target.value)}
                    maxLength={60}
                    placeholder="e.g. Diwali Offer, Holi Sale, New Year Deal"
                    className={input}
                  />
                </label>
                {form.code && Number(form.value) > 0 && (
                  <p className="text-sm rounded-lg bg-[#0F2E57] text-white px-4 py-2.5">
                    🎉 <b>{form.bannerText || "Special offer"}:</b> use code <b className="font-mono">{form.code}</b> for{" "}
                    {discountText({
                      discountType: form.discountType,
                      value: Number(form.value),
                      maxDiscount: form.discountType === "PERCENT" && form.maxDiscount ? Number(form.maxDiscount) : null,
                    })}
                    {form.endsAt && ` · till ${fmt(endOfDayIst(form.endsAt))}`}
                  </p>
                )}
                <p className="text-xs text-gray-500">
                  It shows only while the coupon is active and between its dates, and hides by itself when it ends or hits its
                  limit. If several coupons are on the website, the newest one shows.
                </p>
              </>
            )}
          </div>

          <div className="text-sm">
            <span className="block text-gray-600 mb-1">Plans (none ticked = all plans)</span>
            <div className="flex flex-wrap gap-2">
              {planChoices.map((p) => {
                const on = form.planIds.includes(p.id);
                return (
                  <label key={p.id} className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border text-sm cursor-pointer ${on ? "border-[#1E6FD9] bg-[#E8F3FE]" : "bg-white"}`}>
                    <input
                      type="checkbox"
                      checked={on}
                      onChange={(e) => set("planIds", e.target.checked ? [...form.planIds, p.id] : form.planIds.filter((id) => id !== p.id))}
                    />
                    {p.displayName}
                    <span className="text-xs text-gray-500">{productLabel(p.product)}</span>
                    {!p.isActive && <span className="text-xs text-gray-400">(hidden)</span>}
                  </label>
                );
              })}
            </div>
          </div>

          <label className="text-sm block">
            <span className="block text-gray-600 mb-1">Note (only you see this)</span>
            <input value={form.note} onChange={(e) => set("note", e.target.value)} maxLength={200} placeholder="e.g. Diwali Instagram campaign" className={input} />
          </label>

          <div className="flex gap-2">
            <button type="submit" disabled={saving} className="px-5 py-2.5 bg-[#1E6FD9] hover:bg-[#1558B0] disabled:bg-[#9CC4F0] text-white font-semibold rounded-lg text-sm">
              {saving ? "Saving…" : "Save coupon"}
            </button>
            <button type="button" onClick={() => setEditing(null)} className="px-4 py-2.5 bg-gray-100 rounded-lg text-sm">
              Cancel
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <p className="text-sm text-gray-500">Loading…</p>
      ) : coupons.length === 0 ? (
        <p className="bg-white rounded-xl border p-6 text-sm text-gray-500">No coupons yet.</p>
      ) : (
        <div className="space-y-4">
          {coupons.map((c) => {
            const st = statusOf(c);
            return (
              <div key={c.id} className={`bg-white rounded-xl border p-5 ${c.isActive ? "" : "opacity-70"}`}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-bold text-lg tracking-wider">{c.code}</span>
                      <button onClick={() => copy(c.code)} className="text-xs px-2 py-1 rounded bg-[#E8F3FE] text-[#1558B0]">
                        Copy
                      </button>
                      <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${st.cls}`}>{st.label}</span>
                      {c.showOnWebsite && (
                        <span className="text-xs px-2 py-0.5 rounded-full font-medium bg-orange-100 text-orange-800">
                          On website{c.bannerText ? `: ${c.bannerText}` : ""}
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-gray-800 mt-1 font-medium">
                      {discountText(c)} · {productLabel(c.product)}
                    </p>
                    <p className="text-xs text-gray-500 mt-1">
                      {c.planIds.length ? c.planIds.map(planName).join(", ") : "All plans"} · used {c.usedCount}
                      {c.maxUses != null ? ` / ${c.maxUses}` : ""}
                      {c.oncePerUser ? " · once per account" : ""}
                      {c.startsAt && ` · from ${fmt(c.startsAt)}`}
                      {c.endsAt && ` · till ${fmt(c.endsAt)}`}
                      {c.note && ` · ${c.note}`}
                    </p>
                    {c.usedCount > 0 && <p className="text-xs text-gray-500 mt-1">Total discount given: {inr(c.totalDiscount)}</p>}
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => {
                        setEditing(c.id);
                        setForm(toForm(c));
                        window.scrollTo({ top: 0, behavior: "smooth" });
                      }}
                      className="text-sm px-3 py-2 rounded-lg bg-[#E8F3FE] text-[#1558B0] font-medium"
                    >
                      Edit
                    </button>
                    <button
                      onClick={() => toggle(c)}
                      className={`text-sm px-3 py-2 rounded-lg ${c.isActive ? "bg-red-50 text-red-600" : "bg-emerald-50 text-emerald-700"}`}
                    >
                      {c.isActive ? "Disable" : "Enable"}
                    </button>
                  </div>
                </div>

                {c.uses.length > 0 && (
                  <div className="mt-4 text-sm">
                    <p className="font-medium text-gray-700 mb-1">Used by ({c.usedCount})</p>
                    <ul className="space-y-0.5">
                      {c.uses.map((u, i) => (
                        <li key={i} className="text-gray-700">
                          {u.name} <span className="text-gray-500">({u.email})</span> · paid {inr(u.amount)} · {productLabel(u.product)} · {fmt(u.at)}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
