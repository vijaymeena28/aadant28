"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Pencil, Trash2 } from "lucide-react";
import { confirmDialog } from "@/components/dialogs";
import { api, btnPrimary, btnSoft, inr, input } from "@/lib/hotel/ui";

// Advanced billing — amenities ki list (water park, bonfire, room decoration...). Front desk "Add charge" mein ek tap se room bill mein jodta hai.
interface Amenity {
  id: string;
  name: string;
  price: number;
  sacCode: string | null;
  gstPercent: number;
  isActive: boolean;
}

const EMPTY = { id: "", name: "", price: "", sacCode: "", gstPercent: "0", isActive: true };

export function Amenities({ canEdit }: { canEdit: boolean }) {
  const [rows, setRows] = useState<Amenity[] | null>(null);
  const [f, setF] = useState(EMPTY);
  const [busy, setBusy] = useState(false);

  const load = () => api<Amenity[]>("/hotel/api/amenities?all=1").then((r) => r.ok && setRows(r.data));
  useEffect(() => {
    load();
  }, []);

  const save = async () => {
    if (f.name.trim().length < 2) return toast.error("Enter the amenity name");
    setBusy(true);
    const r = await api("/hotel/api/amenities", f.id ? "PUT" : "POST", { ...f, price: f.price || 0, gstPercent: f.gstPercent || 0 });
    setBusy(false);
    if (!r.ok) return toast.error(r.error);
    toast.success(f.id ? "Amenity updated" : "Amenity added");
    setF(EMPTY);
    load();
  };
  const remove = async (a: Amenity) => {
    if (!(await confirmDialog(`Remove ${a.name}? Bills already made stay the same.`))) return;
    const r = await api(`/hotel/api/amenities?id=${a.id}`, "DELETE");
    if (!r.ok) return toast.error(r.error);
    load();
  };

  return (
    <div className="border-t pt-4">
      <h3 className="text-sm font-semibold text-gray-900">Amenities</h3>
      <p className="text-xs text-gray-500 mt-0.5 mb-3">Water park, bonfire, room decoration and so on. The front desk adds them to a room bill from “Add charge”. GST is added on the bill from the rate you set here.</p>
      {rows && rows.length > 0 && (
        <div className="divide-y border rounded-lg mb-3">
          {rows.map((a) => (
            <div key={a.id} className="flex items-center justify-between gap-2 px-3 py-2 text-sm">
              <div className="min-w-0">
                <p className={`font-medium truncate ${a.isActive ? "text-gray-900" : "text-gray-400 line-through"}`}>{a.name}</p>
                <p className="text-xs text-gray-500">{inr(a.price)}{a.sacCode ? ` · SAC ${a.sacCode}` : ""} · GST {a.gstPercent}%{a.isActive ? "" : " · off"}</p>
              </div>
              {canEdit && (
                <div className="flex shrink-0">
                  <button type="button" onClick={() => setF({ id: a.id, name: a.name, price: String(a.price), sacCode: a.sacCode ?? "", gstPercent: String(a.gstPercent), isActive: a.isActive })} className="w-9 h-9 rounded-lg hover:bg-gray-100 text-gray-600 flex items-center justify-center" aria-label={`Edit ${a.name}`}>
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button type="button" onClick={() => remove(a)} className="w-9 h-9 rounded-lg hover:bg-red-50 text-red-500 flex items-center justify-center" aria-label={`Remove ${a.name}`}>
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
      {rows && rows.length === 0 && <p className="text-sm text-gray-400 mb-3">No amenities yet.</p>}
      {canEdit && (
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 items-end">
          <label className="col-span-2 text-xs font-medium text-gray-700">Name<input className={`${input} mt-1`} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} maxLength={60} placeholder="Water park" /></label>
          <label className="text-xs font-medium text-gray-700">Rate (₹)<input className={`${input} mt-1`} type="number" min={0} step="0.01" value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} /></label>
          <label className="text-xs font-medium text-gray-700">SAC code<input className={`${input} mt-1`} value={f.sacCode} onChange={(e) => setF({ ...f, sacCode: e.target.value.replace(/\D/g, "") })} maxLength={8} placeholder="999799" /></label>
          <label className="text-xs font-medium text-gray-700">GST %<input className={`${input} mt-1`} type="number" min={0} max={28} step="0.01" value={f.gstPercent} onChange={(e) => setF({ ...f, gstPercent: e.target.value })} /></label>
          {f.id && (
            <label className="col-span-2 flex items-center gap-2 text-sm text-gray-700">
              <input type="checkbox" checked={f.isActive} onChange={(e) => setF({ ...f, isActive: e.target.checked })} className="w-4 h-4 accent-[#1E6FD9]" /> Show to the front desk
            </label>
          )}
          <div className="col-span-2 sm:col-span-5 flex gap-2">
            <button type="button" disabled={busy} onClick={save} className={btnPrimary}>{f.id ? "Save amenity" : "Add amenity"}</button>
            {f.id && <button type="button" onClick={() => setF(EMPTY)} className={btnSoft}>Cancel</button>}
          </div>
        </div>
      )}
    </div>
  );
}
