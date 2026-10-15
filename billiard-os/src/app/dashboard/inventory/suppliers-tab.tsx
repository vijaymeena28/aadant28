"use client";

import { confirmDialog } from "@/components/dialogs";
import { useState } from "react";
import { api, input, type Supplier } from "./shared";

export function SuppliersTab({ suppliers, canManage, reload }: { suppliers: Supplier[]; canManage: boolean; reload: () => void }) {
  const [form, setForm] = useState({ name: "", phone: "", notes: "" });
  const [busy, setBusy] = useState(false);

  const add = async () => {
    setBusy(true);
    const d = await api("/billiard/api/inventory/suppliers", "POST", { name: form.name, phone: form.phone || undefined, notes: form.notes || undefined });
    setBusy(false);
    if (d.success) {
      setForm({ name: "", phone: "", notes: "" });
      reload();
    }
  };

  const remove = async (s: Supplier) => {
    if (!(await confirmDialog(`Remove supplier "${s.name}"? Past purchases stay in history.`))) return;
    const d = await api(`/billiard/api/inventory/suppliers?id=${s.id}`, "DELETE");
    if (d.success) reload();
  };

  return (
    <div className="max-w-2xl">
      <div className="bg-white rounded-xl border divide-y mb-5">
        {suppliers.length === 0 && <p className="p-5 text-sm text-gray-500">No suppliers yet.</p>}
        {suppliers.map((s) => (
          <div key={s.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="font-medium text-gray-900">{s.name}</p>
              <p className="text-xs text-gray-500">
                {s.phone && <a href={`tel:${s.phone}`} className="text-[#1E6FD9]">{s.phone}</a>}
                {s.notes && ` · ${s.notes}`}
              </p>
            </div>
            {canManage && <button onClick={() => remove(s)} className="text-sm text-red-500">Remove</button>}
          </div>
        ))}
      </div>
      {canManage && (
        <div className="bg-white rounded-xl border p-4">
          <p className="font-semibold text-gray-900 mb-3">Add supplier</p>
          <div className="grid sm:grid-cols-2 gap-3">
            <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Name (e.g. Sharma Dairy)" className={input} />
            <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="Phone" className={input} />
            <input value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="What they supply (optional)" className={`${input} sm:col-span-2`} />
          </div>
          <button onClick={add} disabled={busy} className="mt-3 px-5 py-2 bg-[#1E6FD9] disabled:bg-[#9CC4F0] text-white font-medium rounded-lg text-sm">
            {busy ? "Saving..." : "Save supplier"}
          </button>
        </div>
      )}
    </div>
  );
}
