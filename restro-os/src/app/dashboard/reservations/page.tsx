"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { CalendarClock, ChevronLeft, ChevronRight, Clock, Globe, MessageCircle, MessageSquare, Phone, Plus, StickyNote, Users, X } from "lucide-react";
import { confirmDialog } from "@/components/dialogs";
import { usePolling } from "@/lib/use-polling";
import { PageSkeleton } from "../page-skeleton";
import { peekCache, putCache } from "@/lib/page-cache";

// Reservations — pehle se table booking (date ke hisaab se) + waitlist (bheed mein line, table ready hone pe bulao)
// + "Website requests": restaurant ki website ke form se aayi request (REQUESTED) — Confirm / Decline

interface Row {
  id: string;
  type: "RESERVATION" | "WAITLIST";
  status: "BOOKED" | "SEATED" | "CANCELLED" | "NO_SHOW" | "WAITING" | "LEFT" | "REQUESTED";
  name: string;
  phone: string | null;
  partySize: number;
  time: string;
  tableId: string | null;
  note: string | null;
  calledAt: string | null;
  seatedAt: string | null;
  // "website" = restaurant ki website se aayi
  createdBy?: string | null;
}

interface TableOpt {
  id: string;
  label: string;
  area: string;
  busy: boolean;
}

interface Data {
  date: string;
  restaurantName: string;
  reservations: Row[];
  // Website se aayi, jawab baaki (purane cache mein nahi hota)
  requests?: Row[];
  waitlist: Row[];
  tables: TableOpt[];
}

const STATUS: Record<Row["status"], { label: string; cls: string }> = {
  BOOKED: { label: "Booked", cls: "bg-purple-100 text-purple-800" },
  WAITING: { label: "Waiting", cls: "bg-amber-100 text-amber-800" },
  SEATED: { label: "Seated", cls: "bg-emerald-100 text-emerald-800" },
  CANCELLED: { label: "Cancelled", cls: "bg-gray-100 text-gray-600" },
  NO_SHOW: { label: "No-show", cls: "bg-red-100 text-red-700" },
  LEFT: { label: "Left", cls: "bg-gray-100 text-gray-600" },
  REQUESTED: { label: "Request", cls: "bg-blue-100 text-blue-800" },
};

const pad = (n: number) => String(n).padStart(2, "0");
// Browser (IST) ki aaj ki date — "2026-10-23"
const localDay = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const shiftDay = (key: string, days: number) => {
  const d = new Date(`${key}T12:00:00`);
  d.setDate(d.getDate() + days);
  return localDay(d);
};
const timeText = (iso: string) => new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
const dayText = (key: string) =>
  key === localDay() ? "Today" : key === shiftDay(localDay(), 1) ? "Tomorrow" : new Date(`${key}T12:00:00`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });
const minsSince = (iso: string) => Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
const waitText = (m: number) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)}h ${m % 60}m`);

const waLink = (phone: string, text: string) => `https://wa.me/91${phone}?text=${encodeURIComponent(text)}`;
const smsLink = (phone: string, text: string) => `sms:+91${phone}?body=${encodeURIComponent(text)}`;

export default function ReservationsPage() {
  const router = useRouter();
  const [tab, setTab] = useState<"RESERVATION" | "WAITLIST">("RESERVATION");
  const [date, setDate] = useState(localDay);
  // Aaj ka pichhla data (isi tab mein) — page turant dikhe, naya peeche se aa jaata hai
  const [data, setData] = useState<Data | null>(() => peekCache<Data>(`reservations:${localDay()}`) ?? null);
  const [error, setError] = useState("");
  const [form, setForm] = useState<{ type: Row["type"]; row?: Row } | null>(null);
  const [seating, setSeating] = useState<Row | null>(null);
  const [, setTick] = useState(0);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/reservations?date=${date}`);
      const j = await res.json();
      if (!j.success) throw new Error(j.error || "Could not load bookings");
      setData(j.data);
      putCache(`reservations:${date}`, j.data);
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load bookings");
    }
  }, [date]);

  useEffect(() => {
    load();
  }, [load]);
  // Doosre phone se booking / waitlist — aur "kitni der se wait" chalta rahe
  usePolling(load, 30_000, { key: date });
  useEffect(() => {
    const t = setInterval(() => setTick((x) => x + 1), 30_000);
    return () => clearInterval(t);
  }, []);

  const act = async (row: Row, action: string, extra: Record<string, unknown> = {}) => {
    const res = await fetch("/api/reservations", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: row.id, action, ...extra }),
    }).catch(() => null);
    const j = await res?.json().catch(() => null);
    if (!j?.success) {
      toast.error(j?.error || "Could not update — check your internet");
      return false;
    }
    load();
    return true;
  };

  const confirmAct = async (row: Row, action: "cancel" | "no_show" | "left", question: string) => {
    if (await confirmDialog(question, { confirmLabel: "Yes", danger: action !== "left" })) {
      if (await act(row, action)) toast.success("Updated", { action: { label: "Undo", onClick: () => act(row, "undo") } });
    }
  };

  // Table ready — WhatsApp / SMS khulta hai (staff ke phone se), aur "Called" yaad rehta hai
  const callGuest = async (row: Row, via: "wa" | "sms") => {
    if (!row.phone || !data) return;
    const text = `Hi ${row.name}, your table at ${data.restaurantName} is ready! Please come to the counter.`;
    window.open(via === "wa" ? waLink(row.phone, text) : smsLink(row.phone, text), "_blank", "noopener");
    act(row, "call");
  };

  const remind = (row: Row) => {
    if (!row.phone || !data) return;
    const when = new Date(row.time);
    const text = `Hi ${row.name}, your table for ${row.partySize} at ${data.restaurantName} is confirmed for ${when.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" })} at ${timeText(row.time)}. See you soon!`;
    window.open(waLink(row.phone, text), "_blank", "noopener");
  };

  const whenText = (row: Row) => `${new Date(row.time).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" })} at ${timeText(row.time)}`;

  // Website ki request — Confirm (booking ban jaati hai, guest ko WhatsApp bhej sakte ho) / Decline
  const confirmRequest = async (row: Row) => {
    if (!(await act(row, "confirm"))) return;
    toast.success(`Booked for ${row.name}`, row.phone ? { action: { label: "Send WhatsApp", onClick: () => remind(row) } } : undefined);
  };
  const declineRequest = async (row: Row) => {
    if (!(await confirmDialog(`Decline the table request from ${row.name}?`, { confirmLabel: "Decline", danger: true }))) return;
    if (!(await act(row, "decline"))) return;
    if (!row.phone || !data) return void toast.success("Declined");
    const text = `Hi ${row.name}, sorry, we cannot take your table request for ${whenText(row)} at ${data.restaurantName}. Please call us for another time.`;
    toast.success("Declined", { action: { label: "Tell on WhatsApp", onClick: () => window.open(waLink(row.phone!, text), "_blank", "noopener") } });
  };
  const askRequest = (row: Row) => {
    if (!row.phone || !data) return;
    const text = `Hi ${row.name}, this is ${data.restaurantName}. We got your table request for ${row.partySize} on ${whenText(row)}.`;
    window.open(waLink(row.phone, text), "_blank", "noopener");
  };

  if (error && !data) {
    return (
      <div className="bg-white rounded-xl border p-8 text-center max-w-md mx-auto">
        <p className="text-gray-600 mb-4">{error}</p>
        <button onClick={load} className="px-5 py-2.5 rounded-lg bg-[#1E6FD9] text-white font-medium">Try again</button>
      </div>
    );
  }
  if (!data) return <PageSkeleton />;

  const tableLabel = (id: string | null) => data.tables.find((t) => t.id === id)?.label ?? null;
  const waiting = data.waitlist.filter((r) => r.status === "WAITING");
  const doneWait = data.waitlist.filter((r) => r.status !== "WAITING").reverse();
  const open = data.reservations.filter((r) => r.status === "BOOKED");
  const guests = open.reduce((a, r) => a + r.partySize, 0);
  const requests = data.requests ?? [];

  return (
    <div className="max-w-4xl">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
        <div>
          <h1 className="text-2xl font-bold">Reservations</h1>
          <p className="text-gray-500 text-sm">Book tables in advance and manage the waiting line.</p>
        </div>
        <button
          onClick={() => setForm({ type: tab })}
          className="h-11 px-4 rounded-lg bg-[#1E6FD9] hover:bg-[#1558B0] text-white font-semibold flex items-center gap-2"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          {tab === "RESERVATION" ? "New reservation" : "Add to waitlist"}
        </button>
      </div>

      {requests.length > 0 && (
        <section aria-label="Website requests" className="mb-5 rounded-xl border border-blue-200 bg-blue-50/60 p-3 sm:p-4">
          <h2 className="flex items-center gap-2 font-semibold text-gray-900">
            <Globe className="w-4 h-4 text-[#1E6FD9]" aria-hidden="true" /> Website requests ({requests.length})
          </h2>
          <p className="text-xs text-gray-600 mt-0.5 mb-3">Sent from your website. A request becomes a booking only when you confirm it.</p>
          <div className="space-y-2">
            {requests.map((r) => (
              <div key={r.id} className="bg-white rounded-xl border p-4">
                <div className="flex flex-wrap items-start gap-4">
                  <div className="w-28 shrink-0">
                    <p className="text-sm font-semibold text-gray-500">{dayText(localDay(new Date(r.time)))}</p>
                    <p className="text-lg font-bold">{timeText(r.time)}</p>
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold">{r.name}</p>
                    <p className="text-sm text-gray-600 flex flex-wrap gap-x-3 gap-y-1 mt-1">
                      <span className="inline-flex items-center gap-1"><Users className="w-3.5 h-3.5" aria-hidden="true" />{r.partySize}</span>
                      {r.phone && <a href={`tel:+91${r.phone}`} className="inline-flex items-center gap-1 text-[#1E6FD9]"><Phone className="w-3.5 h-3.5" aria-hidden="true" />{r.phone}</a>}
                    </p>
                    {r.note && <p className="text-sm text-gray-500 mt-1 flex items-start gap-1"><StickyNote className="w-3.5 h-3.5 mt-0.5 shrink-0" aria-hidden="true" />{r.note}</p>}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2 mt-3">
                  <button onClick={() => confirmRequest(r)} className="h-10 px-4 rounded-lg bg-[#1E6FD9] text-white text-sm font-semibold">Confirm</button>
                  {r.phone && (
                    <button onClick={() => askRequest(r)} className="h-10 px-3 rounded-lg border text-sm font-medium inline-flex items-center gap-1.5">
                      <MessageCircle className="w-4 h-4 text-green-600" aria-hidden="true" /> WhatsApp
                    </button>
                  )}
                  <button onClick={() => declineRequest(r)} className="h-10 px-3 rounded-lg border text-sm font-medium text-red-700">Decline</button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <div role="tablist" className="inline-flex rounded-xl border bg-white p-1 mb-4">
        {(["RESERVATION", "WAITLIST"] as const).map((t) => (
          <button
            key={t}
            role="tab"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className={`h-10 px-4 rounded-lg text-sm font-semibold ${tab === t ? "bg-[#1E6FD9] text-white" : "text-gray-600"}`}
          >
            {t === "RESERVATION" ? "Reservations" : `Waitlist${waiting.length ? ` (${waiting.length})` : ""}`}
          </button>
        ))}
      </div>

      {tab === "RESERVATION" ? (
        <>
          <div className="flex flex-wrap items-center gap-2 mb-4">
            <button onClick={() => setDate(shiftDay(date, -1))} aria-label="Previous day" className="w-10 h-10 rounded-lg border bg-white flex items-center justify-center">
              <ChevronLeft className="w-4 h-4" aria-hidden="true" />
            </button>
            <input
              type="date"
              value={date}
              onChange={(e) => e.target.value && setDate(e.target.value)}
              aria-label="Date"
              className="h-10 border rounded-lg px-3 bg-white"
            />
            <button onClick={() => setDate(shiftDay(date, 1))} aria-label="Next day" className="w-10 h-10 rounded-lg border bg-white flex items-center justify-center">
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
            </button>
            {date !== localDay() && (
              <button onClick={() => setDate(localDay())} className="h-10 px-3 rounded-lg text-sm text-[#1E6FD9] font-medium">Today</button>
            )}
            <span className="text-sm text-gray-500 ml-auto">
              {dayText(date)} · {open.length} booking{open.length === 1 ? "" : "s"} · {guests} guest{guests === 1 ? "" : "s"}
            </span>
          </div>

          {data.reservations.length === 0 ? (
            <div className="bg-white rounded-xl border p-10 text-center text-gray-500">
              <CalendarClock className="w-10 h-10 mx-auto text-gray-300 mb-3" strokeWidth={1.5} aria-hidden="true" />
              No bookings for {dayText(date).toLowerCase() === "today" ? "today" : dayText(date)}.
            </div>
          ) : (
            <div className="space-y-2">
              {data.reservations.map((r) => {
                const isOpen = r.status === "BOOKED";
                const late = isOpen && Date.now() - new Date(r.time).getTime() > 15 * 60_000;
                return (
                  <div key={r.id} className={`bg-white rounded-xl border p-4 ${isOpen ? "" : "opacity-60"}`}>
                    <div className="flex flex-wrap items-start gap-4">
                      <div className="w-20 shrink-0">
                        <p className={`text-lg font-bold ${late ? "text-red-600" : ""}`}>{timeText(r.time)}</p>
                        {late && <p className="text-xs text-red-600 font-medium">Late</p>}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-semibold">{r.name}</p>
                          <span className={`text-xs font-semibold rounded-full px-2 py-0.5 ${STATUS[r.status].cls}`}>{STATUS[r.status].label}</span>
                          {r.createdBy === "website" && <span className="text-xs font-medium rounded-full px-2 py-0.5 bg-blue-50 text-blue-700">Website</span>}
                        </div>
                        <p className="text-sm text-gray-600 flex flex-wrap gap-x-3 gap-y-1 mt-1">
                          <span className="inline-flex items-center gap-1"><Users className="w-3.5 h-3.5" aria-hidden="true" />{r.partySize}</span>
                          {tableLabel(r.tableId) && <span>Table {tableLabel(r.tableId)}</span>}
                          {r.phone && <a href={`tel:+91${r.phone}`} className="inline-flex items-center gap-1 text-[#1E6FD9]"><Phone className="w-3.5 h-3.5" aria-hidden="true" />{r.phone}</a>}
                        </p>
                        {r.note && <p className="text-sm text-gray-500 mt-1 flex items-start gap-1"><StickyNote className="w-3.5 h-3.5 mt-0.5 shrink-0" aria-hidden="true" />{r.note}</p>}
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2 mt-3">
                      {isOpen ? (
                        <>
                          <button onClick={() => setSeating(r)} className="h-10 px-4 rounded-lg bg-[#1E6FD9] text-white text-sm font-semibold">Seat</button>
                          {r.phone && (
                            <button onClick={() => remind(r)} className="h-10 px-3 rounded-lg border text-sm font-medium inline-flex items-center gap-1.5">
                              <MessageCircle className="w-4 h-4 text-green-600" aria-hidden="true" /> WhatsApp reminder
                            </button>
                          )}
                          <button onClick={() => setForm({ type: "RESERVATION", row: r })} className="h-10 px-3 rounded-lg border text-sm font-medium">Edit</button>
                          <button onClick={() => confirmAct(r, "no_show", `Mark ${r.name} as no-show?`)} className="h-10 px-3 rounded-lg border text-sm font-medium">No-show</button>
                          <button onClick={() => confirmAct(r, "cancel", `Cancel the booking for ${r.name}?`)} className="h-10 px-3 rounded-lg border text-sm font-medium text-red-700">Cancel</button>
                        </>
                      ) : (
                        <button onClick={() => act(r, "undo")} className="h-9 px-3 rounded-lg border text-sm font-medium">Undo</button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      ) : (
        <>
          {waiting.length === 0 ? (
            <div className="bg-white rounded-xl border p-10 text-center text-gray-500">
              <Clock className="w-10 h-10 mx-auto text-gray-300 mb-3" strokeWidth={1.5} aria-hidden="true" />
              Nobody is waiting. When the restaurant is full, add guests here and call them when a table is free.
            </div>
          ) : (
            <div className="space-y-2">
              {waiting.map((r, i) => {
                const m = minsSince(r.time);
                return (
                  <div key={r.id} className="bg-white rounded-xl border p-4">
                    <div className="flex flex-wrap items-start gap-4">
                      <div className="w-10 h-10 rounded-full bg-amber-100 text-amber-800 font-bold flex items-center justify-center shrink-0">{i + 1}</div>
                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-semibold">{r.name}</p>
                          {r.calledAt && (
                            <span className="text-xs font-semibold rounded-full px-2 py-0.5 bg-emerald-100 text-emerald-800">Called {waitText(minsSince(r.calledAt))} ago</span>
                          )}
                        </div>
                        <p className="text-sm text-gray-600 flex flex-wrap gap-x-3 gap-y-1 mt-1">
                          <span className="inline-flex items-center gap-1"><Users className="w-3.5 h-3.5" aria-hidden="true" />{r.partySize}</span>
                          <span className={`inline-flex items-center gap-1 ${m >= 30 ? "text-red-600 font-medium" : ""}`}><Clock className="w-3.5 h-3.5" aria-hidden="true" />Waiting {waitText(m)}</span>
                          {r.phone && <a href={`tel:+91${r.phone}`} className="inline-flex items-center gap-1 text-[#1E6FD9]"><Phone className="w-3.5 h-3.5" aria-hidden="true" />{r.phone}</a>}
                        </p>
                        {r.note && <p className="text-sm text-gray-500 mt-1">{r.note}</p>}
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2 mt-3">
                      {r.phone && (
                        <>
                          <button onClick={() => callGuest(r, "wa")} className="h-10 px-3 rounded-lg border-2 border-green-600 text-green-700 text-sm font-semibold inline-flex items-center gap-1.5">
                            <MessageCircle className="w-4 h-4" aria-hidden="true" /> Call (WhatsApp)
                          </button>
                          <button onClick={() => callGuest(r, "sms")} className="h-10 px-3 rounded-lg border text-sm font-medium inline-flex items-center gap-1.5">
                            <MessageSquare className="w-4 h-4" aria-hidden="true" /> SMS
                          </button>
                        </>
                      )}
                      <button onClick={() => setSeating(r)} className="h-10 px-4 rounded-lg bg-[#1E6FD9] text-white text-sm font-semibold">Seat</button>
                      <button onClick={() => setForm({ type: "WAITLIST", row: r })} className="h-10 px-3 rounded-lg border text-sm font-medium">Edit</button>
                      <button onClick={() => confirmAct(r, "left", `${r.name} left without a table?`)} className="h-10 px-3 rounded-lg border text-sm font-medium">Left</button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          {doneWait.length > 0 && (
            <div className="mt-6">
              <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wide mb-2">Earlier today</h2>
              <div className="bg-white rounded-xl border divide-y">
                {doneWait.map((r) => (
                  <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-sm">
                    <span>
                      <b>{r.name}</b> · {r.partySize} · {timeText(r.time)}
                      {r.status === "SEATED" && r.seatedAt && <> · waited {waitText(Math.max(0, Math.round((new Date(r.seatedAt).getTime() - new Date(r.time).getTime()) / 60000)))}</>}
                    </span>
                    <span className="flex items-center gap-2">
                      <span className={`text-xs font-semibold rounded-full px-2 py-0.5 ${STATUS[r.status].cls}`}>{STATUS[r.status].label}</span>
                      <button onClick={() => act(r, "undo")} className="text-xs text-[#1E6FD9] font-medium px-1">Undo</button>
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      {form && (
        <BookingForm
          type={form.type}
          row={form.row}
          date={date}
          tables={data.tables}
          onClose={() => setForm(null)}
          onSaved={(day) => {
            setForm(null);
            if (form.type === "RESERVATION" && day !== date) setDate(day);
            else load();
          }}
        />
      )}

      {seating && (
        <SeatSheet
          row={seating}
          tables={data.tables}
          onClose={() => setSeating(null)}
          onSeat={async (tableId) => {
            if (!(await act(seating, "seat", { tableId }))) return;
            const r = seating;
            setSeating(null);
            if (tableId) {
              const q = new URLSearchParams({ table: tableId, name: r.name, ...(r.phone ? { phone: r.phone } : {}) });
              router.push(`/dashboard/orders/new?${q}`);
            } else toast.success(`${r.name} seated`);
          }}
        />
      )}
    </div>
  );
}

function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center" onClick={onClose}>
      <div role="dialog" aria-label={title} className="bg-white w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl p-5 max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-2 mb-4">
          <h2 className="font-bold text-lg">{title}</h2>
          <button onClick={onClose} aria-label="Close" className="w-10 h-10 -mr-2 -mt-2 flex items-center justify-center text-gray-400">
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

// Agla aadha ghanta — naye form ka default samay
function defaultTime(day: string) {
  const now = new Date();
  if (day !== localDay(now)) return "20:00";
  const d = new Date(Math.ceil(now.getTime() / 1_800_000) * 1_800_000);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function BookingForm({
  type,
  row,
  date,
  tables,
  onClose,
  onSaved,
}: {
  type: Row["type"];
  row?: Row;
  date: string;
  tables: TableOpt[];
  onClose: () => void;
  onSaved: (day: string) => void;
}) {
  const t0 = row ? new Date(row.time) : null;
  const [name, setName] = useState(row?.name ?? "");
  const [phone, setPhone] = useState(row?.phone ?? "");
  const [party, setParty] = useState(String(row?.partySize ?? 2));
  const [day, setDay] = useState(t0 ? localDay(t0) : date < localDay() ? localDay() : date);
  const [time, setTime] = useState(t0 ? `${pad(t0.getHours())}:${pad(t0.getMinutes())}` : defaultTime(date));
  const [tableId, setTableId] = useState(row?.tableId ?? "");
  const [note, setNote] = useState(row?.note ?? "");
  const [saving, setSaving] = useState(false);
  const isRes = type === "RESERVATION";

  const save = async (force = false) => {
    if (saving) return;
    setSaving(true);
    try {
      const body = {
        ...(row ? { action: "edit", id: row.id } : { type }),
        name: name.trim(),
        phone: phone.trim() || undefined,
        partySize: Math.max(1, parseInt(party, 10) || 1),
        note: note.trim() || undefined,
        ...(isRes ? { time: new Date(`${day}T${time}:00`).toISOString(), tableId: tableId || null } : {}),
        force,
      };
      const res = await fetch("/api/reservations", {
        method: row ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const j = await res.json();
      if (j.clash && !force) {
        setSaving(false);
        if (await confirmDialog(`${j.error}. Book it anyway?`, { confirmLabel: "Book anyway" })) return save(true);
        return;
      }
      if (!j.success) {
        toast.error(j.error || "Could not save");
        return;
      }
      toast.success(row ? "Booking updated" : isRes ? "Table booked" : `${name.trim()} added to the waitlist`);
      onSaved(day);
    } catch {
      toast.error("Network problem — please try again");
    } finally {
      setSaving(false);
    }
  };

  const input = "w-full border rounded-lg px-3 h-11 text-sm";
  return (
    <Sheet title={row ? "Edit booking" : isRes ? "New reservation" : "Add to waitlist"} onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
        className="space-y-3"
      >
        <label className="block">
          <span className="text-sm font-medium">Customer name</span>
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} required autoFocus className={input} />
        </label>
        <div className="grid grid-cols-[1fr_6rem] gap-2">
          <label className="block">
            <span className="text-sm font-medium">Mobile</span>
            <input value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" maxLength={14} placeholder="For WhatsApp / SMS" className={input} />
          </label>
          <label className="block">
            <span className="text-sm font-medium">Guests</span>
            <input value={party} onChange={(e) => setParty(e.target.value.replace(/\D/g, ""))} inputMode="numeric" maxLength={3} required className={input} />
          </label>
        </div>
        {isRes && (
          <>
            <div className="grid grid-cols-2 gap-2">
              <label className="block">
                <span className="text-sm font-medium">Date</span>
                <input type="date" value={day} min={localDay()} onChange={(e) => setDay(e.target.value)} required className={input} />
              </label>
              <label className="block">
                <span className="text-sm font-medium">Time</span>
                <input type="time" value={time} onChange={(e) => setTime(e.target.value)} required className={input} />
              </label>
            </div>
            <label className="block">
              <span className="text-sm font-medium">Table (optional)</span>
              <select value={tableId} onChange={(e) => setTableId(e.target.value)} className={`${input} bg-white`}>
                <option value="">Decide later</option>
                {tables.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label} · {t.area}
                  </option>
                ))}
              </select>
            </label>
          </>
        )}
        <label className="block">
          <span className="text-sm font-medium">Note (optional)</span>
          <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} placeholder={isRes ? "Birthday, window seat…" : "High chair, outside seating…"} className={input} />
        </label>
        <button type="submit" disabled={saving || !name.trim()} className="w-full h-12 rounded-xl bg-[#1E6FD9] text-white font-semibold disabled:opacity-50">
          {saving ? "Saving…" : row ? "Save" : isRes ? "Book table" : "Add to waitlist"}
        </button>
      </form>
    </Sheet>
  );
}

function SeatSheet({ row, tables, onClose, onSeat }: { row: Row; tables: TableOpt[]; onClose: () => void; onSeat: (tableId: string | null) => Promise<void> }) {
  const [pick, setPick] = useState<string | null>(row.tableId);
  const [busy, setBusy] = useState(false);
  const areas = [...new Set(tables.map((t) => t.area))];

  return (
    <Sheet title={`Seat ${row.name} (${row.partySize})`} onClose={onClose}>
      <p className="text-sm text-gray-500 mb-3">Pick a table — New Order opens for it with the customer&apos;s details filled in.</p>
      {areas.map((a) => (
        <div key={a} className="mb-3">
          <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1.5">{a}</p>
          <div className="grid grid-cols-4 gap-2">
            {tables
              .filter((t) => t.area === a)
              .map((t) => (
                <button
                  key={t.id}
                  onClick={() => setPick(t.id)}
                  aria-pressed={pick === t.id}
                  className={`min-h-[52px] rounded-lg border-2 text-sm font-semibold ${
                    pick === t.id ? "border-[#1E6FD9] bg-[#EAF3FE] text-[#1E6FD9]" : t.busy ? "border-amber-200 bg-amber-50 text-amber-900" : "border-gray-200 bg-white"
                  }`}
                >
                  {t.label}
                  <span className="block text-[11px] font-normal">{t.busy ? "Busy" : "Free"}</span>
                </button>
              ))}
          </div>
        </div>
      ))}
      <div className="flex gap-2 mt-4">
        <button
          onClick={async () => {
            setBusy(true);
            await onSeat(null);
            setBusy(false);
          }}
          disabled={busy}
          className="flex-1 h-12 rounded-xl border font-semibold text-sm"
        >
          Seated (no order yet)
        </button>
        <button
          onClick={async () => {
            setBusy(true);
            await onSeat(pick);
            setBusy(false);
          }}
          disabled={busy || !pick}
          className="flex-1 h-12 rounded-xl bg-[#1E6FD9] text-white font-semibold text-sm disabled:opacity-50"
        >
          Seat &amp; take order
        </button>
      </div>
    </Sheet>
  );
}
