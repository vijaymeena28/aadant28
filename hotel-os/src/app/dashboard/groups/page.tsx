"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Users, X } from "lucide-react";
import { usePolling } from "@/lib/use-polling";
import { sendWhatsApp } from "@/lib/hotel/wa-share";
import { PageSkeleton } from "@/app/dashboard/page-skeleton";
import { PAY_METHODS, addDaysKey, api, btnPrimary, btnSoft, input, shortDate, peekApi } from "@/lib/hotel/ui";

// Group / company booking — shaadi, tour, company: ek group mein kai rooms, company ke naam GST bill
interface Group {
  id: string;
  groupNumber: string;
  name: string;
  companyName: string | null;
  contactName: string;
  contactPhone: string;
  rooms: number;
  checkIn: string | null;
  checkOut: string | null;
  status: "RESERVED" | "CHECKED_IN" | "CHECKED_OUT" | "CANCELLED";
  billNumber: string | null;
}

const STATUS: Record<Group["status"], { label: string; cls: string }> = {
  RESERVED: { label: "Upcoming", cls: "bg-indigo-100 text-indigo-700" },
  CHECKED_IN: { label: "In house", cls: "bg-blue-100 text-blue-800" },
  CHECKED_OUT: { label: "Checked out", cls: "bg-green-100 text-green-800" },
  CANCELLED: { label: "Cancelled", cls: "bg-gray-200 text-gray-700" },
};

export default function GroupsPage() {
  const [rows, setRows] = useState<Group[] | null>(() => peekApi<Group[]>("/hotel/api/groups"));
  const [creating, setCreating] = useState(false);

  const load = async () => {
    const r = await api<Group[]>("/hotel/api/groups");
    if (r.ok) setRows(r.data);
  };
  usePolling(load, 30000);

  if (!rows) return <PageSkeleton />;
  return (
    <div className="max-w-4xl">
      <div className="flex flex-wrap items-end justify-between gap-3 mb-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 mb-1">Group bookings</h1>
          <p className="text-gray-500 text-sm">Many rooms in one booking — weddings, tours, companies. One GST bill in the company&apos;s name.</p>
        </div>
        <button onClick={() => setCreating(true)} className={btnPrimary}>+ New group booking</button>
      </div>

      {rows.length === 0 ? (
        <div className="bg-white rounded-xl border border-gray-200 p-10 text-center text-gray-500">
          <Users className="w-10 h-10 mx-auto text-gray-300 mb-3" strokeWidth={1.5} aria-hidden="true" />
          No group bookings yet.
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-gray-200 divide-y">
          {rows.map((g) => (
            <Link key={g.id} href={`/dashboard/groups/${g.id}`} className="flex flex-wrap items-center gap-3 p-4 hover:bg-gray-50">
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-gray-900">{g.name} <span className="text-xs font-normal text-gray-500">· {g.groupNumber}</span></p>
                <p className="text-sm text-gray-600">
                  {g.companyName ? `${g.companyName} · ` : ""}{g.rooms} room{g.rooms === 1 ? "" : "s"}
                  {g.checkIn && g.checkOut ? ` · ${shortDate(g.checkIn)} → ${shortDate(g.checkOut)}` : ""}
                </p>
                <p className="text-xs text-gray-500">{g.contactName} · {g.contactPhone}</p>
              </div>
              <span className={`text-[11px] font-semibold rounded-full px-2 py-0.5 ${STATUS[g.status].cls}`}>{STATUS[g.status].label}</span>
            </Link>
          ))}
        </div>
      )}

      {creating && <NewGroup onClose={() => setCreating(false)} />}
    </div>
  );
}

interface AvailRoom {
  id: string;
  number: string;
  floor: string | null;
  status: string;
  roomTypeId: string;
  free: boolean;
}

function NewGroup({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const today = new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10);
  const [f, setF] = useState({
    name: "",
    companyName: "",
    companyGstin: "",
    companyAddress: "",
    contactName: "",
    contactPhone: "",
    checkIn: today,
    checkOut: addDaysKey(today, 1),
    adultsPerRoom: "2",
    source: "PHONE",
    notes: "",
    advance: "",
    method: "CASH",
  });
  const [types, setTypes] = useState<{ id: string; name: string }[]>([]);
  const [rooms, setRooms] = useState<AvailRoom[] | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<{ roomTypes: { id: string; name: string }[] }>("/hotel/api/rooms").then((r) => r.ok && setTypes(r.data.roomTypes));
  }, []);
  useEffect(() => {
    if (f.checkOut <= f.checkIn) return;
    let stale = false;
    setRooms(null);
    api<AvailRoom[]>(`/hotel/api/availability?checkIn=${f.checkIn}&checkOut=${f.checkOut}`).then((r) => {
      if (stale || !r.ok) return;
      setRooms(r.data);
      setPicked((p) => p.filter((id) => r.data.some((x) => x.id === id && x.free)));
    });
    return () => {
      stale = true;
    };
  }, [f.checkIn, f.checkOut]);

  const grouped = useMemo(
    () => types.map((t) => ({ type: t, rooms: (rooms ?? []).filter((r) => r.roomTypeId === t.id) })).filter((g) => g.rooms.length),
    [types, rooms]
  );
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!picked.length) return toast.error("Choose at least one room");
    setBusy(true);
    const r = await api<{ id: string; groupNumber: string; firstBookingId: string | null }>("/hotel/api/groups", "POST", {
      ...f,
      roomIds: picked,
      advance: Number(f.advance) > 0 ? { amount: f.advance, method: f.method } : undefined,
    });
    setBusy(false);
    if (!r.ok) return toast.error(r.error);
    toast.success(`Group ${r.data.groupNumber} booked · ${picked.length} rooms`);
    // Group ka ek hi confirmation — saare rooms us mein
    const first = r.data.firstBookingId;
    if (first) toast("Send the confirmation to the guest?", { action: { label: "WhatsApp", onClick: () => sendWhatsApp(first, "confirm") }, duration: 15000 });
    router.push(`/dashboard/groups/${r.data.id}`);
  };

  const field = (k: keyof typeof f, label: string, extra: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label className="text-sm font-medium text-gray-700">
      {label}
      <input className={`${input} mt-1`} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} {...extra} />
    </label>
  );

  return (
    <div className="fixed inset-0 bg-black/50 flex items-end sm:items-center justify-center z-50 sm:p-4">
      <form onSubmit={submit} className="bg-white rounded-t-2xl sm:rounded-2xl w-full max-w-2xl max-h-[92vh] overflow-y-auto">
        <div className="sticky top-0 bg-white border-b px-5 py-3 flex items-center justify-between z-10">
          <h3 className="text-lg font-bold text-gray-900">New group booking</h3>
          <button type="button" onClick={onClose} className="w-9 h-9 -mr-2 flex items-center justify-center text-gray-500" aria-label="Close"><X className="w-5 h-5" /></button>
        </div>
        <div className="p-5 space-y-4">
          <div className="grid sm:grid-cols-2 gap-3">
            {field("name", "Group name *", { required: true, maxLength: 80, placeholder: "Sharma wedding / ABC Pvt Ltd" })}
            <label className="text-sm font-medium text-gray-700">
              Booked via
              <select className={`${input} mt-1`} value={f.source} onChange={(e) => setF({ ...f, source: e.target.value })}>
                <option value="PHONE">Phone</option>
                <option value="AGENT">Travel agent</option>
                <option value="ONLINE">Online (OTA)</option>
                <option value="WALK_IN">Walk-in</option>
                <option value="OTHER">Other</option>
              </select>
            </label>
            {field("contactName", "Contact person *", { required: true, maxLength: 80 })}
            {field("contactPhone", "Contact mobile *", { required: true, inputMode: "numeric", placeholder: "10-digit number" })}
          </div>
          <div className="rounded-xl border border-dashed p-3 grid sm:grid-cols-2 gap-3">
            <p className="sm:col-span-2 text-sm font-semibold text-gray-800">Company (for GST bill) — optional</p>
            {field("companyName", "Company name", { maxLength: 120 })}
            {field("companyGstin", "Company GSTIN", { maxLength: 15, placeholder: "22AAAAA0000A1Z5" })}
            <div className="sm:col-span-2">{field("companyAddress", "Company address", { maxLength: 300 })}</div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {field("checkIn", "Check-in", { type: "date", min: today, required: true })}
            {field("checkOut", "Check-out", { type: "date", min: addDaysKey(f.checkIn, 1), required: true })}
            {field("adultsPerRoom", "Adults per room", { type: "number", min: 1, max: 10 })}
          </div>
          <div>
            <p className="text-sm font-medium text-gray-700 mb-1.5">Rooms <span className="font-normal text-gray-500">· {picked.length} chosen</span></p>
            {!rooms ? (
              <p className="text-sm text-gray-400">Checking free rooms…</p>
            ) : (
              <div className="space-y-3">
                {grouped.map((g) => (
                  <div key={g.type.id}>
                    <p className="text-xs font-semibold text-gray-500 mb-1 flex items-center gap-2">
                      {g.type.name}
                      <button type="button" className="text-[#1558B0] underline font-normal" onClick={() => setPicked((p) => Array.from(new Set([...p, ...g.rooms.filter((r) => r.free).map((r) => r.id)])))}>select all free</button>
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {g.rooms.map((r) => (
                        <button type="button" key={r.id} disabled={!r.free} onClick={() => toggle(r.id)} aria-pressed={picked.includes(r.id)}
                          className={`min-w-14 h-11 px-3 rounded-lg border text-sm font-semibold ${picked.includes(r.id) ? "bg-[#1E6FD9] border-[#1E6FD9] text-white" : r.free ? "bg-white hover:bg-gray-50" : "bg-gray-100 text-gray-400 line-through cursor-not-allowed"}`}>
                          {r.number}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="grid grid-cols-2 gap-3">
            {field("advance", "Advance paid (₹)", { type: "number", min: 0, placeholder: "0" })}
            <label className="text-sm font-medium text-gray-700">
              Paid by
              <select className={`${input} mt-1`} value={f.method} onChange={(e) => setF({ ...f, method: e.target.value })}>
                {PAY_METHODS.map((m) => <option key={m} value={m}>{m}</option>)}
              </select>
            </label>
          </div>
          <label className="block text-sm font-medium text-gray-700">
            Notes
            <textarea rows={2} className={`${input} mt-1 resize-none`} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} maxLength={500} />
          </label>
          <p className="text-xs text-gray-500">Each room gets its own booking (rates from the rate calendar). Guest names per room can be changed in each booking later.</p>
        </div>
        <div className="sticky bottom-0 bg-white border-t px-5 py-3 flex justify-end gap-2">
          <button type="button" onClick={onClose} className={btnSoft}>Cancel</button>
          <button disabled={busy || !picked.length} className={btnPrimary}>{busy ? "Booking…" : `Book ${picked.length || ""} room${picked.length === 1 ? "" : "s"}`}</button>
        </div>
      </form>
    </div>
  );
}
