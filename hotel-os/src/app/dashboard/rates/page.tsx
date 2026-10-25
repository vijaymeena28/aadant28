"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { confirmDialog } from "@/components/dialogs";
import { PageSkeleton } from "@/app/dashboard/page-skeleton";
import { api, btnPrimary, inr, input } from "@/lib/hotel/ui";
import { SmartPricing } from "./smart-pricing";

// Rate calendar — har din ka rate dekho; tyohar / season ke liye khaas rate lagao (normal aur weekend rate Rooms & rates mein)
interface RoomType {
  id: string;
  name: string;
  baseRate: number;
  weekendRate: number | null;
}
interface Day {
  date: string;
  rate: number;
  kind: "base" | "weekend" | "special" | "dynamic";
  label?: string | null;
  before?: number;
  occupancy?: number;
}

const KIND: Record<Day["kind"], string> = {
  base: "bg-white border-gray-200",
  weekend: "bg-indigo-50 border-indigo-200",
  special: "bg-amber-50 border-amber-300",
  // Smart pricing ne badla — upar (bhara) gulabi, neeche (khaali) hara
  dynamic: "bg-rose-50 border-rose-200",
};
const LABEL: Record<Day["kind"], string> = { base: "text-gray-500", weekend: "text-indigo-700", special: "text-amber-800", dynamic: "text-rose-700" };

const monthKey = (d: Date) => d.toISOString().slice(0, 7);

export default function RateCalendarPage() {
  const [types, setTypes] = useState<RoomType[] | null>(null);
  const [typeId, setTypeId] = useState("");
  const [month, setMonth] = useState(() => monthKey(new Date(Date.now() + 5.5 * 3600_000)));
  const [days, setDays] = useState<Day[] | null>(null);
  const [form, setForm] = useState({ from: "", to: "", rate: "", label: "", all: false });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<{ roomTypes: RoomType[] }>("/hotel/api/rooms").then((r) => {
      if (!r.ok) return toast.error(r.error);
      setTypes(r.data.roomTypes);
      if (r.data.roomTypes[0]) setTypeId(r.data.roomTypes[0].id);
    });
  }, []);

  const load = async () => {
    if (!typeId) return;
    setDays(null);
    const r = await api<Day[]>(`/hotel/api/rates?roomTypeId=${typeId}&month=${month}`);
    if (r.ok) setDays(r.data);
    else toast.error(r.error);
  };
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [typeId, month]);

  const shift = (n: number) => {
    const d = new Date(`${month}-01T00:00:00Z`);
    d.setUTCMonth(d.getUTCMonth() + n);
    setMonth(monthKey(d));
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const r = await api<{ days: number; types: number }>("/hotel/api/rates", "POST", {
      roomTypeIds: form.all ? (types ?? []).map((t) => t.id) : [typeId],
      from: form.from,
      to: form.to || form.from,
      rate: form.rate,
      label: form.label,
    });
    setBusy(false);
    if (!r.ok) return toast.error(r.error);
    toast.success(`Special rate set for ${r.data.days} day${r.data.days === 1 ? "" : "s"}`);
    setForm({ ...form, rate: "", label: "" });
    load();
  };

  const clear = async (d: Day) => {
    if (!(await confirmDialog(`Remove the special rate on ${d.date}? It goes back to the normal / weekend rate.`, { confirmLabel: "Remove" }))) return;
    const r = await api(`/hotel/api/rates?roomTypeId=${typeId}&from=${d.date}&to=${d.date}`, "DELETE");
    if (!r.ok) return toast.error(r.error);
    load();
  };

  if (!types) return <PageSkeleton />;
  if (types.length === 0) {
    return (
      <div className="bg-white rounded-xl border p-10 text-center text-gray-600">
        Add room types first in <Link href="/dashboard/rooms" className="text-[#1558B0] underline">Rooms &amp; rates</Link>.
      </div>
    );
  }
  const type = types.find((t) => t.id === typeId);
  const first = days?.[0] ? new Date(`${days[0].date}T00:00:00Z`).getUTCDay() : 0;

  return (
    <div className="max-w-5xl">
      <h1 className="text-2xl font-bold text-gray-900 mb-1">Rate calendar</h1>
      <p className="text-gray-500 mb-4">
        Rate for every night. Normal and weekend rates are in <Link href="/dashboard/rooms" className="text-[#1558B0] underline">Rooms &amp; rates</Link>, weekend nights in Settings. Set festival or season rates here.
      </p>

      <div className="flex flex-wrap items-center gap-3 mb-4">
        <select value={typeId} onChange={(e) => setTypeId(e.target.value)} className="h-10 px-3 border border-gray-300 rounded-lg text-sm bg-white" aria-label="Room type">
          {types.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
        <div className="flex items-center gap-1">
          <button onClick={() => shift(-1)} className="w-10 h-10 rounded-lg border bg-white flex items-center justify-center" aria-label="Previous month"><ChevronLeft className="w-4 h-4" /></button>
          <span className="w-36 text-center font-semibold">{new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" })}</span>
          <button onClick={() => shift(1)} className="w-10 h-10 rounded-lg border bg-white flex items-center justify-center" aria-label="Next month"><ChevronRight className="w-4 h-4" /></button>
        </div>
        {type && <span className="text-xs text-gray-500">Normal {inr(type.baseRate)}{type.weekendRate != null ? ` · Weekend ${inr(type.weekendRate)}` : ""}</span>}
      </div>

      <div className="flex flex-wrap gap-3 text-xs text-gray-600 mb-2">
        <span className="inline-flex items-center gap-1"><span className="w-3 h-3 rounded border bg-white" /> Normal</span>
        <span className="inline-flex items-center gap-1"><span className="w-3 h-3 rounded border border-indigo-200 bg-indigo-50" /> Weekend</span>
        <span className="inline-flex items-center gap-1"><span className="w-3 h-3 rounded border border-amber-300 bg-amber-50" /> Special (tap to remove)</span>
        <span className="inline-flex items-center gap-1"><span className="w-3 h-3 rounded border border-rose-200 bg-rose-50" /> Smart pricing</span>
      </div>

      {!days ? (
        <PageSkeleton />
      ) : (
        <div className="grid grid-cols-7 gap-1.5 mb-6">
          {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => <p key={d} className="text-center text-xs font-semibold text-gray-500">{d}</p>)}
          {Array.from({ length: first }).map((_, i) => <div key={`x${i}`} />)}
          {days.map((d) => (
            <button key={d.date} onClick={() => (d.kind === "special" ? clear(d) : setForm({ ...form, from: d.date, to: d.date }))}
              title={d.kind === "special" ? "Remove special rate" : "Set a special rate from this day"}
              className={`rounded-lg border p-1.5 text-left min-h-16 ${d.kind === "dynamic" && d.before != null && d.rate < d.before ? "bg-emerald-50 border-emerald-200" : KIND[d.kind]}`}>
              <span className="block text-xs text-gray-500">{Number(d.date.slice(8))}</span>
              <span className="block text-sm font-semibold text-gray-900">{inr(d.rate)}</span>
              {d.kind === "dynamic" && d.before != null && <span className="block text-[10px] text-gray-400 line-through">{inr(d.before)}</span>}
              {d.label && <span className={`block text-[10px] truncate ${d.kind === "dynamic" && d.before != null && d.rate < d.before ? "text-emerald-700" : LABEL[d.kind]}`}>{d.label}</span>}
            </button>
          ))}
        </div>
      )}

      <SmartPricing types={types.map((t) => ({ id: t.id, name: t.name }))} onChanged={load} />

      <form onSubmit={save} className="bg-white rounded-xl border border-gray-200 p-5">
        <h2 className="font-semibold text-gray-900 mb-3">Set a special rate (festival, wedding season, event)</h2>
        <div className="grid sm:grid-cols-4 gap-3">
          <label className="text-sm font-medium text-gray-700">From<input type="date" className={`${input} mt-1`} value={form.from} onChange={(e) => setForm({ ...form, from: e.target.value, to: form.to && form.to >= e.target.value ? form.to : e.target.value })} required /></label>
          <label className="text-sm font-medium text-gray-700">To<input type="date" className={`${input} mt-1`} value={form.to} min={form.from} onChange={(e) => setForm({ ...form, to: e.target.value })} /></label>
          <label className="text-sm font-medium text-gray-700">Rate / night (₹)<input type="number" min={1} className={`${input} mt-1`} value={form.rate} onChange={(e) => setForm({ ...form, rate: e.target.value })} required /></label>
          <label className="text-sm font-medium text-gray-700">Name (optional)<input className={`${input} mt-1`} value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} maxLength={40} placeholder="Diwali" /></label>
        </div>
        <label className="flex items-center gap-2 text-sm text-gray-700 mt-3">
          <input type="checkbox" checked={form.all} onChange={(e) => setForm({ ...form, all: e.target.checked })} className="w-4 h-4 accent-[#1E6FD9]" />
          Same rate for all room types (otherwise only {type?.name})
        </label>
        <button disabled={busy} className={`${btnPrimary} mt-3`}>{busy ? "Saving…" : "Set rate"}</button>
        <p className="text-xs text-gray-500 mt-2">New bookings use these rates night by night. Bookings already made keep their rates.</p>
      </form>
    </div>
  );
}
