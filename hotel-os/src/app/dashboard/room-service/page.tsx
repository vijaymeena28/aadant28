"use client";

import { useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Printer, Settings2, Star } from "lucide-react";
import { confirmDialog } from "@/components/dialogs";
import { usePolling } from "@/lib/use-polling";
import { peekCache, putCache } from "@/lib/page-cache";
import { usePendingPatches } from "@/lib/optimistic";
import { PageSkeleton } from "@/app/dashboard/page-skeleton";
import { api, btnPrimary, btnSoft, inr } from "@/lib/hotel/ui";
import { STAFF_TYPES, lineText, type ServiceLine } from "@/lib/hotel/services";
import { DateFilter, dayHeading, groupByDay, istKey, rangeQuery, type DateRange } from "../date-filter";

// Room ke QR se aaye — free items, food order, staff bulao, feedback. New → On the way (Accept) → Done.
// Food order Done = room ke bill mein jud jaata hai.

interface Req {
  id: string;
  kind: "ITEMS" | "ORDER" | "STAFF" | "FEEDBACK";
  status: "NEW" | "ACCEPTED" | "DONE" | "CANCELLED";
  roomNumber: string;
  guestName: string;
  guestPhone: string;
  bookingId: string;
  items: ServiceLine[] | null;
  total: number;
  staffType: string | null;
  message: string | null;
  rating: number | null;
  createdAt: string;
  updatedAt: string;
}

const KIND: Record<Req["kind"], { label: string; cls: string }> = {
  ITEMS: { label: "Free items", cls: "bg-teal-100 text-teal-800" },
  ORDER: { label: "Food order", cls: "bg-orange-100 text-orange-800" },
  STAFF: { label: "Staff", cls: "bg-indigo-100 text-indigo-800" },
  FEEDBACK: { label: "Feedback", cls: "bg-pink-100 text-pink-800" },
};

const ago = (iso: string) => {
  const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  return m < 1 ? "just now" : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.floor(m / 60)}h ${m % 60}m ago` : `${Math.floor(m / 1440)}d ago`;
};

function what(r: Req) {
  if (r.kind === "STAFF") {
    const t = STAFF_TYPES.find((x) => x.key === r.staffType);
    return t ? `${t.emoji} ${t.label}` : "Staff request";
  }
  if (r.kind === "FEEDBACK") return "Guest feedback";
  return (r.items ?? []).map(lineText).join(", ");
}

export default function RoomServicePage() {
  const [view, setView] = useState<"open" | "done">("open");
  const [rows, setRows] = useState<Req[] | null>(() => peekCache<Req[]>("hotel-rs:open") ?? null);
  const [busyId, setBusyId] = useState<string | null>(null);
  // Room number se dhoondo + din
  const [find, setFind] = useState("");
  const [range, setRange] = useState<DateRange>(null);

  const pendingPatches = usePendingPatches<Req>();

  const load = async () => {
    const r = await api<Req[]>(`/hotel/api/service-requests?view=${view}${rangeQuery(range)}`);
    if (r.ok) {
      setRows(pendingPatches.apply(r.data));
      if (!range) putCache(`hotel-rs:${view}`, r.data);
    }
  };
  usePolling(load, 10000, { key: `${view}${rangeQuery(range)}` });

  const act = async (r: Req, action: "accept" | "done" | "cancel") => {
    if (action === "cancel" && !(await confirmDialog(`Cancel this request from room ${r.roomNumber}?`))) return;
    // Turant badle — "On the way" pe status, Done/Cancel pe khuli list se hate; galti pe wapas
    setBusyId(r.id);
    pendingPatches.begin(r.id, action === "accept" ? ({ status: "ACCEPTED" } as Partial<Req>) : view === "open" ? null : ({ status: action === "done" ? "DONE" : "CANCELLED" } as Partial<Req>));
    setRows((rows) => (rows ? pendingPatches.apply(rows) : rows));
    const res = await api(`/hotel/api/service-requests/${r.id}`, "PATCH", { action });
    pendingPatches.end(r.id);
    setBusyId(null);
    if (!res.ok) toast.error(res.error);
    load();
  };

  if (!rows) return <PageSkeleton />;
  const fresh = rows.filter((r) => r.status === "NEW").length;
  const term = find.trim().toLowerCase();
  const shown = term ? rows.filter((r) => r.roomNumber.toLowerCase().includes(term) || r.guestName.toLowerCase().includes(term)) : rows;

  return (
    <div className="max-w-4xl">
      <div className="flex flex-wrap items-end justify-between gap-3 mb-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 mb-1">Room service</h1>
          <p className="text-gray-500 text-sm">Requests guests send from the QR in their room</p>
        </div>
        <Link href="/dashboard/room-service/setup" className={`${btnSoft} inline-flex items-center gap-2`}><Settings2 className="w-4 h-4" aria-hidden="true" /> Items &amp; guest info</Link>
      </div>

      <div className="flex flex-wrap items-center gap-3 mb-4">
      <div className="flex gap-1 bg-gray-100 rounded-xl p-1 w-fit">
        {(["open", "done"] as const).map((v) => (
          <button key={v} onClick={() => { setView(v); setRows(peekCache<Req[]>(`hotel-rs:${v}`) ?? null); }}
            className={`px-3 py-1.5 rounded-lg text-sm font-medium ${view === v ? "bg-white shadow-sm" : "text-gray-600"}`}>
            {v === "open" ? `To do${view === "open" && fresh ? ` (${fresh} new)` : ""}` : "Done"}
          </button>
        ))}
      </div>
        <input value={find} onChange={(e) => setFind(e.target.value)} placeholder="Room number or guest" aria-label="Search room number or guest"
          className="h-10 w-48 px-3 border border-gray-300 rounded-lg text-sm" />
        <DateFilter value={range} onChange={(r) => { setRange(r); setRows(null); }} />
      </div>

      {shown.length === 0 ? (
        <div className="bg-white rounded-xl border border-gray-200 p-10 text-center text-gray-500">
          {view === "open" ? "Nothing to do right now." : "No finished requests yet."}
        </div>
      ) : (
        groupByDay(shown, (r) => istKey(r.createdAt)).map((g) => (
        <div key={g.day} className="mb-4">
        <p className="text-xs font-semibold uppercase tracking-wide text-gray-500 mb-1.5">{dayHeading(g.day)} · {g.rows.length}</p>
        <div className="grid gap-3">
          {g.rows.map((r) => (
            <div key={r.id} className={`bg-white rounded-xl border-2 p-4 flex gap-4 ${r.status === "NEW" ? "border-amber-300" : "border-gray-200"}`}>
              <div className="w-16 shrink-0 text-center">
                <p className="text-[10px] uppercase text-gray-500">Room</p>
                <p className="text-2xl font-bold text-[#0F2E57] leading-tight">{r.roomNumber}</p>
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`text-[11px] font-semibold rounded-full px-2 py-0.5 ${KIND[r.kind].cls}`}>{KIND[r.kind].label}</span>
                  <span className="text-xs text-gray-500">{ago(r.createdAt)} · {r.guestName}</span>
                  {r.status === "ACCEPTED" && <span className="text-[11px] font-semibold rounded-full px-2 py-0.5 bg-blue-100 text-blue-800">On the way</span>}
                  {r.status === "DONE" && <span className="text-[11px] font-semibold rounded-full px-2 py-0.5 bg-green-100 text-green-800">Done</span>}
                  {r.status === "CANCELLED" && <span className="text-[11px] font-semibold rounded-full px-2 py-0.5 bg-gray-200 text-gray-600">Cancelled</span>}
                </div>
                <p className="font-semibold text-gray-900 mt-1">{what(r)}</p>
                {r.kind === "ORDER" && (
                  <p className="text-sm text-gray-700">
                    Total <b>{inr(r.total)}</b>
                    {r.status === "DONE" ? " · added to room bill" : " · goes to the room bill when delivered"}
                  </p>
                )}
                {r.rating ? (
                  <p className="flex gap-0.5 mt-1" aria-label={`${r.rating} out of 5`}>
                    {[1, 2, 3, 4, 5].map((n) => <Star key={n} className={`w-4 h-4 ${n <= r.rating! ? "fill-amber-400 text-amber-400" : "text-gray-300"}`} aria-hidden="true" />)}
                  </p>
                ) : null}
                {r.message && <p className="text-sm text-gray-700 mt-1 bg-gray-50 rounded-lg px-2 py-1.5">{r.message}</p>}
                {(r.status === "NEW" || r.status === "ACCEPTED") && (
                  <div className="flex flex-wrap gap-2 mt-3">
                    {r.status === "NEW" && r.kind !== "FEEDBACK" && (
                      <button disabled={busyId === r.id} onClick={() => act(r, "accept")} className={btnSoft}>On the way</button>
                    )}
                    <button disabled={busyId === r.id} onClick={() => act(r, "done")} className={btnPrimary}>{r.kind === "FEEDBACK" ? "Mark read" : r.kind === "ORDER" ? "Delivered · add to bill" : "Done"}</button>
                    {r.kind !== "FEEDBACK" && (
                      <button disabled={busyId === r.id} onClick={() => act(r, "cancel")} className="px-4 py-2.5 text-red-600 hover:bg-red-50 rounded-lg text-sm font-medium">Cancel</button>
                    )}
                    {r.kind === "ORDER" && (
                      <a href={`/hotel/print/kot/${r.id}?auto=1`} target="_blank" rel="noreferrer" className="px-4 py-2.5 text-gray-700 hover:bg-gray-100 rounded-lg text-sm font-medium inline-flex items-center gap-1.5">
                        <Printer className="w-4 h-4" aria-hidden="true" /> Print KOT
                      </a>
                    )}
                    <a href={`tel:${r.guestPhone}`} className="px-4 py-2.5 text-[#1558B0] hover:bg-[#E8F3FE] rounded-lg text-sm font-medium">Call guest</a>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
        </div>
        ))
      )}
    </div>
  );
}
