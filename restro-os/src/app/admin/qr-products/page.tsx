"use client";

import { toast } from "sonner";
import { promptDialog } from "@/components/dialogs";
import { useCallback, useEffect, useState } from "react";
import { Pause, Pencil, Play } from "lucide-react";

interface Product { id: string; name: string; description: string | null; price: number; isActive: boolean }

const input = "w-full px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#1E6FD9]";

// Printed QR ke items aur rate — owners inhi mein se chunte hain
export default function AdminQrProducts() {
  const [items, setItems] = useState<Product[]>([]);
  const [form, setForm] = useState({ name: "", description: "", price: "" });
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    const j = await (await fetch("/api/admin/qr-products")).json();
    if (j.success) setItems(j.data);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const call = async (method: string, body: object) => {
    setSaving(true);
    try {
      const j = await (await fetch("/api/admin/qr-products", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })).json();
      if (!j.success) toast.error(j.error);
      else load();
      return j.success;
    } finally {
      setSaving(false);
    }
  };

  const add = async () => {
    if (await call("POST", { name: form.name, description: form.description || undefined, price: parseFloat(form.price) || 0 })) {
      setForm({ name: "", description: "", price: "" });
    }
  };

  const editPrice = async (p: Product) => {
    const v = await promptDialog(`New price for "${p.name}" (₹ per table)`, String(p.price));
    if (v && parseFloat(v) > 0) call("PATCH", { id: p.id, price: parseFloat(v) });
  };

  return (
    <div className="max-w-3xl">
      <h1 className="text-2xl font-bold text-gray-900 mb-1">QR Print Items</h1>
      <p className="text-sm text-gray-500 mb-6">What restaurants can order, and the price per table. Paused items are hidden from owners.</p>

      <div className="bg-white rounded-xl border divide-y mb-6">
        {items.length === 0 && <p className="p-5 text-sm text-gray-500">No items yet — add your first one below.</p>}
        {items.map((p) => (
          <div key={p.id} className={`flex flex-wrap items-center justify-between gap-3 p-4 ${p.isActive ? "" : "opacity-50"}`}>
            <div>
              <p className="font-semibold text-gray-900">{p.name} · ₹{p.price}</p>
              {p.description && <p className="text-xs text-gray-500">{p.description}</p>}
            </div>
            <div className="flex gap-3 text-sm">
              <button onClick={() => editPrice(p)} disabled={saving} className="text-[#1E6FD9]"><Pencil className="w-4 h-4" aria-hidden="true" /> Price</button>
              <button onClick={() => call("PATCH", { id: p.id, isActive: !p.isActive })} disabled={saving} className="text-gray-600">
                {p.isActive ? <><Pause className="w-4 h-4" aria-hidden="true" /> Pause</> : <><Play className="w-4 h-4" aria-hidden="true" /> Activate</>}
              </button>
            </div>
          </div>
        ))}
      </div>

      <div className="bg-white rounded-xl border p-5">
        <p className="font-semibold text-gray-900 mb-3">Add an item</p>
        <div className="grid sm:grid-cols-2 gap-3">
          <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Name (e.g. Acrylic Table Stand)" className={input} />
          <input type="number" min={1} value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} placeholder="Price per table (₹)" className={input} />
          <input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Short description (size, material)" className={`${input} sm:col-span-2`} />
        </div>
        <button onClick={add} disabled={saving} className="mt-4 px-5 py-2 bg-[#1E6FD9] hover:bg-[#1558B0] disabled:bg-[#9CC4F0] text-white font-medium rounded-lg text-sm">
          + Add item
        </button>
      </div>
    </div>
  );
}
