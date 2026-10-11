"use client";

import { useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Camera, Check, PackageSearch, X } from "lucide-react";
import { confirmDialog, promptDialog } from "@/components/dialogs";
import { usePolling } from "@/lib/use-polling";
import { PageSkeleton } from "@/app/dashboard/page-skeleton";
import { api, btnPrimary, btnSoft, input, peekApi } from "@/lib/hotel/ui";
import { idPhotoDataUrl } from "@/lib/hotel/photo";
import { DateFilter, rangeQuery, type DateRange } from "../date-filter";

// Lost & found — room mein chhoota saaman: kahan mila, kahan rakha, kis guest ka ho sakta hai, guest ko diya ya nahi
interface Item {
  id: string;
  itemNumber: string;
  roomNumber: string | null;
  description: string;
  storedAt: string | null;
  hasPhoto: boolean;
  status: "KEPT" | "RETURNED" | "DISPOSED";
  foundBy: string;
  foundAt: string;
  returnedTo: string | null;
  returnedAt: string | null;
  note: string | null;
  guest: { bookingId: string; bookingNumber: string; name: string; phone: string } | null;
}

const when = (iso: string) => new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

export default function LostFoundPage() {
  const [view, setView] = useState<"kept" | "closed">("kept");
  const [range, setRange] = useState<DateRange>(null);
  const [data, setData] = useState<{ items: Item[]; rooms: { id: string; number: string }[] } | null>(() => peekApi("/hotel/api/lost-found?view=kept"));
  const [adding, setAdding] = useState(false);

  const load = async () => {
    const r = await api<{ items: Item[]; rooms: { id: string; number: string }[] }>(`/hotel/api/lost-found?view=${view}${rangeQuery(range)}`);
    if (r.ok) setData(r.data);
  };
  usePolling(load, 30000, { key: `${view}${rangeQuery(range)}` });

  const act = async (i: Item, body: object, ok: string) => {
    const r = await api(`/hotel/api/lost-found/${i.id}`, "PATCH", body);
    if (!r.ok) return toast.error(r.error);
    toast.success(ok);
    load();
  };
  const giveBack = async (i: Item) => {
    const to = await promptDialog("Given to (name, phone)", i.guest ? `${i.guest.name}, ${i.guest.phone}` : "", { confirmLabel: "Mark returned" });
    if (to === null || !to.trim()) return;
    act(i, { action: "return", returnedTo: to }, "Marked returned");
  };
  const dispose = async (i: Item) => {
    if (!(await confirmDialog(`Mark "${i.description}" as donated / thrown away?`, { confirmLabel: "Mark disposed" }))) return;
    act(i, { action: "dispose" }, "Marked disposed");
  };

  if (!data) return <PageSkeleton />;

  return (
    <div className="max-w-4xl">
      <div className="flex flex-wrap items-end justify-between gap-3 mb-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 mb-1">Lost &amp; found</h1>
          <p className="text-gray-500 text-sm">Things guests leave behind. The last guest of that room is shown so you can call them.</p>
        </div>
        <button onClick={() => setAdding(true)} className={btnPrimary}>+ Add found item</button>
      </div>
      <div className="flex flex-wrap items-center gap-3 mb-4">
        <div className="flex gap-1 bg-gray-100 rounded-xl p-1">
          {(["kept", "closed"] as const).map((v) => (
            <button key={v} onClick={() => { setView(v); setData(null); }} className={`px-3 py-1.5 rounded-lg text-sm font-medium ${view === v ? "bg-white shadow-sm" : "text-gray-600"}`}>
              {v === "kept" ? "With us" : "Returned / disposed"}
            </button>
          ))}
        </div>
        <DateFilter value={range} onChange={(r) => { setRange(r); setData(null); }} />
      </div>

      {data.items.length === 0 ? (
        <div className="bg-white rounded-xl border border-gray-200 p-10 text-center text-gray-500">
          <PackageSearch className="w-10 h-10 mx-auto text-gray-300 mb-3" strokeWidth={1.5} aria-hidden="true" />
          Nothing here.
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 gap-3">
          {data.items.map((i) => (
            <div key={i.id} className="bg-white rounded-xl border border-gray-200 p-4 flex gap-3">
              {i.hasPhoto ? (
                <a href={`/hotel/api/lost-found/${i.id}/photo`} target="_blank" rel="noreferrer" className="shrink-0">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`/hotel/api/lost-found/${i.id}/photo`} alt="" className="w-20 h-20 rounded-lg object-cover border" />
                </a>
              ) : (
                <span className="w-20 h-20 rounded-lg bg-gray-100 flex items-center justify-center shrink-0"><PackageSearch className="w-7 h-7 text-gray-300" aria-hidden="true" /></span>
              )}
              <div className="min-w-0 flex-1 text-sm">
                <p className="font-semibold text-gray-900">{i.description}</p>
                <p className="text-xs text-gray-500">{i.itemNumber}{i.roomNumber ? ` · Room ${i.roomNumber}` : ""} · {when(i.foundAt)} · {i.foundBy}</p>
                {i.storedAt && <p className="text-gray-700">Kept at: {i.storedAt}</p>}
                {i.guest && (
                  <p className="text-gray-700">
                    Last guest: <Link href={`/dashboard/bookings/${i.guest.bookingId}`} className="text-[#1558B0] underline">{i.guest.name}</Link> ·{" "}
                    <a href={`tel:${i.guest.phone}`} className="text-[#1558B0]">{i.guest.phone}</a>
                  </p>
                )}
                {i.status === "RETURNED" && <p className="text-green-700">Returned to {i.returnedTo}{i.returnedAt ? ` · ${when(i.returnedAt)}` : ""}</p>}
                {i.status === "DISPOSED" && <p className="text-gray-500">Disposed{i.returnedAt ? ` · ${when(i.returnedAt)}` : ""}</p>}
                {i.note && <p className="text-gray-500">{i.note}</p>}
                <div className="flex flex-wrap gap-2 mt-2">
                  {i.status === "KEPT" ? (
                    <>
                      <button onClick={() => giveBack(i)} className={`${btnPrimary} inline-flex items-center gap-1.5`}><Check className="w-4 h-4" aria-hidden="true" /> Returned</button>
                      <button onClick={() => dispose(i)} className={btnSoft}>Disposed</button>
                    </>
                  ) : (
                    <button onClick={() => act(i, { action: "reopen" }, "Back to “with us”")} className="text-xs text-gray-500 underline">Undo</button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {adding && <AddItem rooms={data.rooms} onClose={() => setAdding(false)} onDone={() => { setAdding(false); load(); }} />}
    </div>
  );
}

function AddItem({ rooms, onClose, onDone }: { rooms: { id: string; number: string }[]; onClose: () => void; onDone: () => void }) {
  const [f, setF] = useState({ roomId: "", description: "", storedAt: "Reception", note: "" });
  const [photo, setPhoto] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const onPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      setPhoto(await idPhotoDataUrl(file, 1000));
    } catch {
      toast.error("Could not read the photo");
    }
  };
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const r = await api<{ itemNumber: string }>("/hotel/api/lost-found", "POST", { ...f, roomId: f.roomId || null, photo: photo ?? undefined });
    setBusy(false);
    if (!r.ok) return toast.error(r.error);
    toast.success(`Saved as ${r.data.itemNumber}`);
    onDone();
  };
  return (
    <div className="fixed inset-0 bg-black/50 flex items-end sm:items-center justify-center z-50 sm:p-4">
      <form onSubmit={submit} className="bg-white rounded-t-2xl sm:rounded-2xl p-5 max-w-md w-full max-h-[90vh] overflow-y-auto space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-bold text-gray-900">Found item</h3>
          <button type="button" onClick={onClose} className="w-9 h-9 -mr-2 flex items-center justify-center text-gray-500" aria-label="Close"><X className="w-5 h-5" /></button>
        </div>
        <label className="block text-sm font-medium text-gray-700">
          What was found? *
          <input className={`${input} mt-1`} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} placeholder="Black phone charger" maxLength={200} required />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="text-sm font-medium text-gray-700">
            Room
            <select className={`${input} mt-1`} value={f.roomId} onChange={(e) => setF({ ...f, roomId: e.target.value })}>
              <option value="">Not in a room</option>
              {rooms.map((r) => <option key={r.id} value={r.id}>Room {r.number}</option>)}
            </select>
          </label>
          <label className="text-sm font-medium text-gray-700">
            Kept at
            <input className={`${input} mt-1`} value={f.storedAt} onChange={(e) => setF({ ...f, storedAt: e.target.value })} maxLength={80} />
          </label>
        </div>
        <label className={`flex items-center justify-center gap-2 h-11 rounded-xl border-2 border-dashed text-sm font-medium cursor-pointer ${photo ? "border-green-300 bg-green-50 text-green-800" : "border-[#9CC4F0] text-[#1558B0]"}`}>
          <Camera className="w-4 h-4" aria-hidden="true" /> {photo ? "Photo added · change" : "Add photo (optional)"}
          <input type="file" accept="image/*" capture="environment" onChange={onPhoto} className="hidden" />
        </label>
        <input className={input} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} placeholder="Note (optional)" maxLength={300} aria-label="Note" />
        <button disabled={busy} className={`${btnPrimary} w-full`}>{busy ? "Saving…" : "Save"}</button>
      </form>
    </div>
  );
}
