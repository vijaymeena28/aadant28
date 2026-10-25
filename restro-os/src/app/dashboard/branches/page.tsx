"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Pencil, Plus, Store, X } from "lucide-react";
import { PageSkeleton } from "../page-skeleton";
import { confirmDialog } from "@/components/dialogs";
import { clearPageCache } from "@/lib/page-cache";
import { MenuSyncCard } from "./menu-sync";

interface Branch {
  id: string;
  name: string;
  address: string | null;
  city: string | null;
  phone: string | null;
  isActive: boolean;
  isMain: boolean;
  tables: number;
  dishes: number;
  planEndsOn: string | null;
}

const input = "w-full h-11 px-3 border border-gray-300 rounded-lg text-sm";
const fmt = (d: string) => new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });

// Branches — har branch ka apna menu, tables, orders, billing aur plan
export default function BranchesPage() {
  const [data, setData] = useState<{ current: string; isOwner: boolean; outlets: Branch[] } | null>(null);
  const [form, setForm] = useState<{ id?: string; name: string; address: string; city: string; phone: string; copyFrom: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const j = await (await fetch("/api/outlets")).json();
      if (j.success) setData(j.data);
      else toast.error(j.error);
    } catch {
      toast.error("Could not load branches");
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const switchTo = async (id: string, then = "/dashboard") => {
    const j = await (await fetch("/api/outlets/switch", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ outletId: id }) })).json().catch(() => null);
    if (!j?.success) return toast.error(j?.error || "Could not switch branch");
    clearPageCache();
    window.location.href = then;
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    setError("");
    setSaving(true);
    try {
      const body = form.id
        ? { id: form.id, name: form.name, address: form.address, city: form.city, phone: form.phone }
        : { name: form.name, address: form.address, city: form.city, phone: form.phone, copyFromOutletId: form.copyFrom || undefined };
      const j = await (await fetch("/api/outlets", { method: form.id ? "PATCH" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })).json();
      if (!j.success) return setError(j.error || "Could not save");
      if (form.id) toast.success("Branch updated");
      else toast.success(j.data.copied ? `Branch added with ${j.data.copied.dishes} dishes from the menu` : "Branch added");
      setForm(null);
      load();
    } catch {
      setError("Network problem — please try again");
    } finally {
      setSaving(false);
    }
  };

  const toggle = async (b: Branch) => {
    if (b.isActive && !(await confirmDialog(`Turn off "${b.name}"? Its QR codes and dashboard will stop working until you turn it on again.`, { confirmLabel: "Turn off", danger: true }))) return;
    const j = await (await fetch("/api/outlets", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: b.id, isActive: !b.isActive }) })).json().catch(() => null);
    if (!j?.success) return toast.error(j?.error || "Could not update");
    toast.success(b.isActive ? "Branch turned off" : "Branch turned on");
    load();
  };

  if (!data) return <PageSkeleton />;
  const activeBranches = data.outlets.filter((o) => o.isActive);

  return (
    <div className="max-w-3xl">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-5">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <Store className="w-6 h-6 text-amber-600" aria-hidden="true" /> Branches
          </h1>
          <p className="text-gray-500">Each branch has its own menu, tables, orders, billing and plan.</p>
        </div>
        {data.isOwner && (
          <button onClick={() => { setError(""); setForm({ name: "", address: "", city: "", phone: "", copyFrom: data.current }); }} className="h-11 px-4 rounded-lg bg-[#1E6FD9] hover:bg-[#1558B0] text-white font-semibold flex items-center gap-2">
            <Plus className="w-4 h-4" aria-hidden="true" /> Add branch
          </button>
        )}
      </div>

      <div className="grid gap-3">
        {data.outlets.map((b) => {
          const current = b.id === data.current;
          const planOk = !!b.planEndsOn;
          return (
            <div key={b.id} className={`bg-white rounded-xl border p-4 sm:p-5 ${current ? "border-amber-300 ring-1 ring-amber-200" : ""} ${b.isActive ? "" : "opacity-60"}`}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-bold text-gray-900">{b.name}</p>
                    {b.isMain && <span className="text-xs font-semibold bg-gray-100 text-gray-700 rounded-full px-2 py-0.5">Main</span>}
                    {current && <span className="text-xs font-semibold bg-amber-100 text-amber-800 rounded-full px-2 py-0.5">You are here</span>}
                    {!b.isActive && <span className="text-xs font-semibold bg-gray-100 text-gray-600 rounded-full px-2 py-0.5">Off</span>}
                  </div>
                  {(b.address || b.city) && <p className="text-sm text-gray-600 mt-0.5">{[b.address, b.city].filter(Boolean).join(", ")}</p>}
                  <p className="text-xs text-gray-500 mt-1">
                    {b.dishes} dishes · {b.tables} tables ·{" "}
                    {planOk ? <span className="text-emerald-700 font-semibold">Plan active till {fmt(b.planEndsOn!)}</span> : <span className="text-red-600 font-semibold">No active plan</span>}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {b.isActive && !current && (
                    <button onClick={() => switchTo(b.id)} className="h-9 px-3 rounded-lg border text-sm font-semibold hover:bg-gray-50">Open</button>
                  )}
                  {b.isActive && !planOk && data.isOwner && (
                    <button onClick={() => switchTo(b.id, "/dashboard/subscribe")} className="h-9 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold">Buy plan</button>
                  )}
                  <button onClick={() => { setError(""); setForm({ id: b.id, name: b.name, address: b.address ?? "", city: b.city ?? "", phone: b.phone ?? "", copyFrom: "" }); }} aria-label={`Edit ${b.name}`} className="w-9 h-9 rounded-lg border flex items-center justify-center text-gray-600 hover:bg-gray-50">
                    <Pencil className="w-4 h-4" />
                  </button>
                  {data.isOwner && !b.isMain && (
                    <button onClick={() => toggle(b)} className="h-9 px-3 rounded-lg border text-sm font-semibold text-gray-700 hover:bg-gray-50">{b.isActive ? "Turn off" : "Turn on"}</button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {data.isOwner && activeBranches.length >= 2 && (
        <MenuSyncCard branches={activeBranches.map((b) => ({ id: b.id, name: b.name }))} current={activeBranches.some((b) => b.id === data.current) ? data.current : activeBranches[0].id} />
      )}

      <p className="text-xs text-gray-500 mt-4">
        Customers, loyalty, offers and staff are shared by all branches. Use the branch box at the top of the sidebar to switch between branches.
      </p>

      {form && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center" onClick={() => setForm(null)}>
          <form onSubmit={save} onClick={(e) => e.stopPropagation()} className="bg-white w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl p-5 sm:p-6 grid gap-3">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold">{form.id ? "Edit branch" : "Add branch"}</h2>
              <button type="button" onClick={() => setForm(null)} aria-label="Close" className="w-11 h-11 rounded-xl flex items-center justify-center text-gray-500 hover:bg-gray-100">
                <X className="w-6 h-6" />
              </button>
            </div>
            <label className="grid gap-1 text-sm font-medium">Branch name<input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} maxLength={60} placeholder="e.g. Malviya Nagar" className={input} /></label>
            <label className="grid gap-1 text-sm font-medium">Address<input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} maxLength={200} className={input} /></label>
            <div className="grid grid-cols-2 gap-3">
              <label className="grid gap-1 text-sm font-medium">City<input value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} maxLength={60} className={input} /></label>
              <label className="grid gap-1 text-sm font-medium">Phone<input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} maxLength={20} inputMode="tel" className={input} /></label>
            </div>
            {!form.id && (
              <label className="grid gap-1 text-sm font-medium">
                Copy the menu from
                <select value={form.copyFrom} onChange={(e) => setForm({ ...form, copyFrom: e.target.value })} className={`${input} bg-white`}>
                  <option value="">Don&apos;t copy — start with an empty menu</option>
                  {activeBranches.map((o) => (
                    <option key={o.id} value={o.id}>{o.name} ({o.dishes} dishes)</option>
                  ))}
                </select>
                <span className="text-xs font-normal text-gray-500">Dishes, prices, photos, sizes and add-ons are copied. You can change them later for this branch only.</span>
              </label>
            )}
            {!form.id && (
              <p className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                Each branch needs its own plan. After adding, tap &quot;Buy plan&quot; to start taking orders in this branch.
              </p>
            )}
            {error && <p className="text-sm text-red-600" role="alert">{error}</p>}
            <button type="submit" disabled={saving} className="h-12 rounded-xl bg-[#1E6FD9] hover:bg-[#1558B0] disabled:opacity-60 text-white font-semibold">
              {saving ? "Saving…" : form.id ? "Save" : "Add branch"}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
