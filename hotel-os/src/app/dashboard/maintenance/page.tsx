"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Wrench, X } from "lucide-react";
import { promptDialog } from "@/components/dialogs";
import { usePolling } from "@/lib/use-polling";
import { PageSkeleton } from "@/app/dashboard/page-skeleton";
import { api, btnPrimary, btnSoft, inr, input, peekApi } from "@/lib/hotel/ui";
import { DateFilter, rangeQuery, type DateRange } from "../date-filter";

// Maintenance tickets — "AC kharab · Room 204" → kisko diya → kaam shuru → theek (kharcha). Room ko block kar sakte hain
interface Ticket {
  id: string;
  ticketNumber: string;
  roomId: string | null;
  roomNumber: string | null;
  place: string | null;
  title: string;
  details: string | null;
  priority: "LOW" | "NORMAL" | "URGENT";
  status: "OPEN" | "IN_PROGRESS" | "DONE" | "CANCELLED";
  blocksRoom: boolean;
  assignedToId: string | null;
  assignedTo: string;
  createdBy: string;
  cost: number | null;
  resolution: string | null;
  createdAt: string;
  doneAt: string | null;
}
interface Data {
  tickets: Ticket[];
  rooms: { id: string; number: string }[];
  staff: { id: string; name: string; role: string }[];
}

const PRIORITY: Record<Ticket["priority"], string> = { URGENT: "bg-red-100 text-red-700", NORMAL: "bg-gray-100 text-gray-700", LOW: "bg-sky-50 text-sky-700" };
const STATUS: Record<Ticket["status"], string> = { OPEN: "Open", IN_PROGRESS: "Working on it", DONE: "Fixed", CANCELLED: "Cancelled" };
const when = (iso: string) => new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

export default function MaintenancePage() {
  const [view, setView] = useState<"open" | "done">("open");
  const [range, setRange] = useState<DateRange>(null);
  const [data, setData] = useState<Data | null>(() => peekApi<Data>("/hotel/api/maintenance?view=open"));
  const [creating, setCreating] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = async () => {
    const r = await api<Data>(`/hotel/api/maintenance?view=${view}${rangeQuery(range)}`);
    if (r.ok) setData(r.data);
  };
  usePolling(load, 20000, { key: `${view}${rangeQuery(range)}` });

  const act = async (t: Ticket, body: object, ok?: string) => {
    setBusyId(t.id);
    const r = await api(`/hotel/api/maintenance/${t.id}`, "PATCH", body);
    setBusyId(null);
    if (!r.ok) return toast.error(r.error);
    if (ok) toast.success(ok);
    load();
  };

  const finish = async (t: Ticket) => {
    const cost = await promptDialog(`Fixed: ${t.title}. Cost (₹, 0 if none)`, "0", { inputType: "number", confirmLabel: "Next" });
    if (cost === null) return;
    const resolution = await promptDialog("What was done? (optional)", "", { confirmLabel: "Mark fixed" });
    if (resolution === null) return;
    act(t, { action: "done", cost: Number(cost) || 0, resolution }, t.blocksRoom ? "Fixed. Room is ready again." : "Fixed");
  };

  if (!data) return <PageSkeleton />;
  const totalCost = data.tickets.reduce((s, t) => s + (t.cost ?? 0), 0);

  return (
    <div className="max-w-4xl">
      <div className="flex flex-wrap items-end justify-between gap-3 mb-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 mb-1">Maintenance</h1>
          <p className="text-gray-500 text-sm">Repairs in rooms and around the hotel. &ldquo;Report a problem&rdquo; in Housekeeping also makes a ticket.</p>
        </div>
        <button onClick={() => setCreating(true)} className={btnPrimary}>+ New ticket</button>
      </div>

      <div className="flex flex-wrap items-center gap-3 mb-4">
        <div className="flex gap-1 bg-gray-100 rounded-xl p-1">
          {(["open", "done"] as const).map((v) => (
            <button key={v} onClick={() => { setView(v); setData(null); }} className={`px-3 py-1.5 rounded-lg text-sm font-medium ${view === v ? "bg-white shadow-sm" : "text-gray-600"}`}>
              {v === "open" ? "Open" : "Closed"}
            </button>
          ))}
        </div>
        <DateFilter value={range} onChange={(r) => { setRange(r); setData(null); }} />
        {view === "done" && totalCost > 0 && <span className="text-sm text-gray-600">Repair cost: <b>{inr(totalCost)}</b></span>}
      </div>

      {data.tickets.length === 0 ? (
        <div className="bg-white rounded-xl border border-gray-200 p-10 text-center text-gray-500">
          <Wrench className="w-10 h-10 mx-auto text-gray-300 mb-3" strokeWidth={1.5} aria-hidden="true" />
          {view === "open" ? "Nothing to repair right now." : "No closed tickets."}
        </div>
      ) : (
        <div className="grid gap-3">
          {data.tickets.map((t) => (
            <div key={t.id} className={`bg-white rounded-xl border-2 p-4 ${t.priority === "URGENT" && view === "open" ? "border-red-300" : "border-gray-200"}`}>
              <div className="flex flex-wrap items-start gap-3">
                <div className="w-16 shrink-0 text-center">
                  {t.roomNumber ? (
                    <>
                      <p className="text-[10px] uppercase text-gray-500">Room</p>
                      <p className="text-2xl font-bold text-[#0F2E57] leading-tight">{t.roomNumber}</p>
                    </>
                  ) : (
                    <p className="text-xs font-semibold text-gray-600 mt-2">{t.place}</p>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-gray-900">{t.title}</span>
                    <span className={`text-[11px] font-semibold rounded-full px-2 py-0.5 ${PRIORITY[t.priority]}`}>{t.priority}</span>
                    <span className="text-xs text-gray-500">{t.ticketNumber} · {STATUS[t.status]}</span>
                    {t.blocksRoom && view === "open" && <span className="text-[11px] font-semibold rounded-full px-2 py-0.5 bg-gray-800 text-white">Room blocked</span>}
                  </div>
                  {t.details && <p className="text-sm text-gray-700 mt-1">{t.details}</p>}
                  <p className="text-xs text-gray-500 mt-1">By {t.createdBy || "staff"} · {when(t.createdAt)}{t.doneAt ? ` · closed ${when(t.doneAt)}` : ""}</p>
                  {t.status === "DONE" && (
                    <p className="text-sm text-green-700 mt-1">{t.cost ? `Cost ${inr(t.cost)}` : "No cost"}{t.resolution ? ` · ${t.resolution}` : ""}</p>
                  )}
                  {view === "open" && (
                    <div className="flex flex-wrap items-center gap-2 mt-3">
                      <select value={t.assignedToId ?? ""} onChange={(e) => act(t, { action: "assign", assignedToId: e.target.value || null }, "Assigned")} aria-label="Assign to"
                        className="h-10 px-2 border rounded-lg text-sm">
                        <option value="">Not assigned</option>
                        {data.staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                      </select>
                      {t.status === "OPEN" && <button disabled={busyId === t.id} onClick={() => act(t, { action: "start" })} className={btnSoft}>Start work</button>}
                      <button disabled={busyId === t.id} onClick={() => finish(t)} className={btnPrimary}>Fixed</button>
                      <button disabled={busyId === t.id} onClick={() => act(t, { action: "cancel" }, "Ticket cancelled")} className="px-4 py-2.5 text-red-600 hover:bg-red-50 rounded-lg text-sm font-medium">Cancel</button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {creating && <NewTicket data={data} onClose={() => setCreating(false)} onDone={() => { setCreating(false); load(); }} />}
    </div>
  );
}

function NewTicket({ data, onClose, onDone }: { data: Data; onClose: () => void; onDone: () => void }) {
  const [f, setF] = useState({ roomId: "", place: "", title: "", details: "", priority: "NORMAL", blocksRoom: true, assignedToId: "" });
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const r = await api<{ ticketNumber: string }>("/hotel/api/maintenance", "POST", {
      ...f,
      roomId: f.roomId || null,
      assignedToId: f.assignedToId || null,
      blocksRoom: !!f.roomId && f.blocksRoom,
    });
    setBusy(false);
    if (!r.ok) return toast.error(r.error);
    toast.success(`Ticket ${r.data.ticketNumber} created`);
    onDone();
  };
  return (
    <div className="fixed inset-0 bg-black/50 flex items-end sm:items-center justify-center z-50 sm:p-4">
      <form onSubmit={submit} className="bg-white rounded-t-2xl sm:rounded-2xl p-5 max-w-md w-full max-h-[90vh] overflow-y-auto space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-bold text-gray-900">New maintenance ticket</h3>
          <button type="button" onClick={onClose} className="w-9 h-9 -mr-2 flex items-center justify-center text-gray-500" aria-label="Close"><X className="w-5 h-5" /></button>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <label className="text-sm font-medium text-gray-700">
            Room
            <select className={`${input} mt-1`} value={f.roomId} onChange={(e) => setF({ ...f, roomId: e.target.value })}>
              <option value="">Not a room</option>
              {data.rooms.map((r) => <option key={r.id} value={r.id}>Room {r.number}</option>)}
            </select>
          </label>
          {!f.roomId && (
            <label className="text-sm font-medium text-gray-700">
              Place *
              <input className={`${input} mt-1`} value={f.place} onChange={(e) => setF({ ...f, place: e.target.value })} placeholder="Lift, lobby…" maxLength={60} required />
            </label>
          )}
          <label className="text-sm font-medium text-gray-700">
            Priority
            <select className={`${input} mt-1`} value={f.priority} onChange={(e) => setF({ ...f, priority: e.target.value })}>
              <option value="URGENT">Urgent</option>
              <option value="NORMAL">Normal</option>
              <option value="LOW">Low</option>
            </select>
          </label>
        </div>
        <label className="block text-sm font-medium text-gray-700">
          Problem *
          <input className={`${input} mt-1`} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="AC not cooling" maxLength={120} required />
        </label>
        <label className="block text-sm font-medium text-gray-700">
          Details
          <textarea rows={2} className={`${input} mt-1 resize-none`} value={f.details} onChange={(e) => setF({ ...f, details: e.target.value })} maxLength={500} />
        </label>
        <label className="block text-sm font-medium text-gray-700">
          Assign to
          <select className={`${input} mt-1`} value={f.assignedToId} onChange={(e) => setF({ ...f, assignedToId: e.target.value })}>
            <option value="">Not now</option>
            {data.staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </label>
        {f.roomId && (
          <label className="flex items-start gap-2 text-sm text-gray-700">
            <input type="checkbox" checked={f.blocksRoom} onChange={(e) => setF({ ...f, blocksRoom: e.target.checked })} className="w-4 h-4 mt-0.5 accent-[#1E6FD9]" />
            <span>Block the room (no booking / check-in until fixed)</span>
          </label>
        )}
        <button disabled={busy} className={`${btnPrimary} w-full`}>{busy ? "Saving…" : "Create ticket"}</button>
      </form>
    </div>
  );
}
