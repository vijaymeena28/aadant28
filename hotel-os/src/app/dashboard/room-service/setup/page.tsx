"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { ArrowLeft, Pause, Play, Plus, Trash2 } from "lucide-react";
import { confirmDialog } from "@/components/dialogs";
import { PageSkeleton } from "@/app/dashboard/page-skeleton";
import { api, btnPrimary, btnSoft, input } from "@/lib/hotel/ui";
import { DEFAULT_FREE_ITEMS } from "@/lib/hotel/services";

// Room page ki cheezein — free items + guest ko dikhne wali jaankari (WiFi, WhatsApp, review...). Khana: Menu page

interface Item {
  id: string;
  name: string;
  maxQty: number;
  isActive: boolean;
  stockId: string | null;
  stockPerUnit: number;
}
interface Info {
  wifiName: string;
  wifiPassword: string;
  whatsappNumber: string;
  receptionPhone: string;
  reviewUrl: string;
  infoText: string;
  emergency: { label: string; phone: string }[];
}

const label = "block text-sm font-medium text-gray-700";

export default function RoomServiceSetupPage() {
  const [items, setItems] = useState<Item[] | null>(null);
  const [info, setInfo] = useState<Info | null>(null);
  const [newItem, setNewItem] = useState("");
  // Stock list — free item Done hone pe stock ghate
  const [stock, setStock] = useState<{ id: string; name: string; unit: string }[]>([]);

  const [saving, setSaving] = useState(false);

  const loadItems = async () => {
    const r = await api<Item[]>("/hotel/api/service-items?kind=FREE");
    if (r.ok) setItems(r.data);
    else toast.error(r.error);
  };
  useEffect(() => {
    api<{ items: { id: string; name: string; unit: string }[] }>("/hotel/api/stock").then((r) => r.ok && setStock(r.data.items));
    loadItems();
    api<Info>("/hotel/api/guest-info").then((r) => {
      if (r.ok) setInfo(r.data);
      else toast.error(r.error);
    });
  }, []);

  const addItems = async (names: string[]) => {
    const clean = names.map((n) => n.trim()).filter(Boolean);
    if (!clean.length) return;
    const r = await api("/hotel/api/service-items", "POST", { kind: "FREE", names: clean });
    if (!r.ok) return toast.error(r.error);
    setNewItem("");
    loadItems();
  };

  const patchItem = async (id: string, body: object) => {
    const r = await api("/hotel/api/service-items", "PATCH", { id, ...body });
    if (!r.ok) return toast.error(r.error);
    loadItems();
  };

  const removeItem = async (i: { id: string; name: string }) => {
    if (!(await confirmDialog(`Remove "${i.name}"?`))) return;
    const r = await api(`/hotel/api/service-items?id=${i.id}`, "DELETE");
    if (!r.ok) return toast.error(r.error);
    loadItems();
  };

  const saveInfo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!info) return;
    setSaving(true);
    // Adhoori line (naam ya number khaali) mat bhejo
    const emergency = info.emergency.filter((e) => e.label.trim() && e.phone.trim());
    const r = await api("/hotel/api/guest-info", "PUT", { ...info, emergency });
    setSaving(false);
    if (!r.ok) return toast.error(r.error);
    toast.success("Saved. Guests see it right away.");
  };

  if (!items || !info) return <PageSkeleton />;
  const missingDefaults = DEFAULT_FREE_ITEMS.filter((n) => !items.some((i) => i.name.toLowerCase() === n.toLowerCase()));

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <Link href="/dashboard/room-service" className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-800 mb-2"><ArrowLeft className="w-4 h-4" aria-hidden="true" /> Room service</Link>
        <h1 className="text-2xl font-bold text-gray-900 mb-1">Items &amp; guest info</h1>
        <p className="text-gray-500">What guests see when they scan the QR in their room. Food is set up in <Link href="/dashboard/menu" className="text-[#1558B0] underline">Menu</Link>.</p>
      </div>

      {/* Free items */}
      <section className="bg-white rounded-xl border border-gray-200 p-5">
        <h2 className="font-semibold text-gray-900">Free (complimentary) items</h2>
        <p className="text-xs text-gray-500 mb-3">Guests can ask for these at no charge.</p>
        <form onSubmit={(e) => { e.preventDefault(); addItems(newItem.split(",")); }} className="flex gap-2">
          <input className={input} value={newItem} onChange={(e) => setNewItem(e.target.value)} placeholder="e.g. Towel, Water bottle" aria-label="New item" maxLength={300} />
          <button className={`${btnPrimary} inline-flex items-center gap-1.5 shrink-0`}><Plus className="w-4 h-4" aria-hidden="true" /> Add</button>
        </form>
        {missingDefaults.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 mt-3">
            <span className="text-xs text-gray-500">Quick add:</span>
            {missingDefaults.map((n) => (
              <button key={n} onClick={() => addItems([n])} className="px-2.5 py-1 rounded-full border text-xs hover:bg-gray-50">+ {n}</button>
            ))}
          </div>
        )}
        {items.length > 0 && (
          <ul className="divide-y mt-4">
            {items.map((i) => (
              <li key={i.id} className={`flex items-center gap-3 py-2 ${i.isActive ? "" : "opacity-50"}`}>
                <span className="flex-1 min-w-0 font-medium text-gray-900 truncate">{i.name}</span>
                {stock.length > 0 && (
                  <select value={i.stockId ?? ""} onChange={(e) => patchItem(i.id, { stockId: e.target.value || null })} className="border rounded-lg h-9 px-1 text-sm max-w-36" aria-label={`Stock for ${i.name}`} title="Reduce this stock when delivered">
                    <option value="">No stock link</option>
                    {stock.map((s) => <option key={s.id} value={s.id}>Stock: {s.name}</option>)}
                  </select>
                )}
                <label className="text-xs text-gray-500 flex items-center gap-1">
                  Max
                  <select value={i.maxQty} onChange={(e) => patchItem(i.id, { maxQty: Number(e.target.value) })} className="border rounded-lg h-9 px-1 text-sm" aria-label={`Max quantity for ${i.name}`}>
                    {[1, 2, 3, 4, 5, 6, 8, 10].map((n) => <option key={n} value={n}>{n}</option>)}
                  </select>
                </label>
                <button onClick={() => patchItem(i.id, { isActive: !i.isActive })} title={i.isActive ? "Hide" : "Show"} aria-label={i.isActive ? `Hide ${i.name}` : `Show ${i.name}`} className="w-9 h-9 rounded-lg hover:bg-gray-100 flex items-center justify-center text-gray-600">
                  {i.isActive ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                </button>
                <button onClick={() => removeItem(i)} aria-label={`Remove ${i.name}`} className="w-9 h-9 rounded-lg hover:bg-red-50 text-red-600 flex items-center justify-center"><Trash2 className="w-4 h-4" /></button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Guest info */}
      <form onSubmit={saveInfo} className="bg-white rounded-xl border border-gray-200 p-5 space-y-4">
        <h2 className="font-semibold text-gray-900">Guest info</h2>
        <div className="grid sm:grid-cols-2 gap-3">
          <label className={label}>WiFi name<input className={`${input} mt-1`} value={info.wifiName} onChange={(e) => setInfo({ ...info, wifiName: e.target.value })} maxLength={64} /></label>
          <label className={label}>WiFi password<input className={`${input} mt-1`} value={info.wifiPassword} onChange={(e) => setInfo({ ...info, wifiPassword: e.target.value })} maxLength={64} autoComplete="off" /></label>
          <label className={label}>WhatsApp number<input className={`${input} mt-1`} value={info.whatsappNumber} onChange={(e) => setInfo({ ...info, whatsappNumber: e.target.value })} inputMode="numeric" placeholder="10-digit mobile" /></label>
          <label className={label}>Reception phone<input className={`${input} mt-1`} value={info.receptionPhone} onChange={(e) => setInfo({ ...info, receptionPhone: e.target.value })} inputMode="tel" /></label>
        </div>
        <label className={label}>Google review link<input className={`${input} mt-1`} value={info.reviewUrl} onChange={(e) => setInfo({ ...info, reviewUrl: e.target.value })} placeholder="https://g.page/r/…/review" /></label>
        <label className={label}>
          Hotel info for guests
          <textarea rows={5} className={`${input} mt-1 resize-y`} value={info.infoText} onChange={(e) => setInfo({ ...info, infoText: e.target.value })} maxLength={2000}
            placeholder={"Breakfast: 7:30 – 10:30 am, ground floor\nCheck-out: 11 am\nNo smoking in rooms"} />
        </label>

        <div>
          <p className={label}>Emergency numbers</p>
          <div className="space-y-2 mt-1">
            {info.emergency.map((e, idx) => (
              <div key={idx} className="flex gap-2">
                <input className={input} value={e.label} onChange={(ev) => setInfo({ ...info, emergency: info.emergency.map((x, i) => (i === idx ? { ...x, label: ev.target.value } : x)) })} placeholder="Name (Doctor, Police…)" aria-label="Emergency name" maxLength={40} />
                <input className={input} value={e.phone} onChange={(ev) => setInfo({ ...info, emergency: info.emergency.map((x, i) => (i === idx ? { ...x, phone: ev.target.value } : x)) })} placeholder="Phone" aria-label="Emergency phone" inputMode="tel" />
                <button type="button" onClick={() => setInfo({ ...info, emergency: info.emergency.filter((_, i) => i !== idx) })} aria-label="Remove number" className="w-11 shrink-0 rounded-lg hover:bg-red-50 text-red-600 flex items-center justify-center"><Trash2 className="w-4 h-4" /></button>
              </div>
            ))}
            {info.emergency.length < 10 && (
              <button type="button" onClick={() => setInfo({ ...info, emergency: [...info.emergency, { label: "", phone: "" }] })} className={`${btnSoft} inline-flex items-center gap-1.5`}><Plus className="w-4 h-4" aria-hidden="true" /> Add number</button>
            )}
          </div>
        </div>

        <button disabled={saving} className={btnPrimary}>{saving ? "Saving…" : "Save guest info"}</button>
      </form>
    </div>
  );
}
