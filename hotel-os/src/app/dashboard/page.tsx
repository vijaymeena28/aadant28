"use client";

import { useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { BedDouble, CalendarDays, LogIn, LogOut, Phone, Search, Sparkle, Users, UtensilsCrossed, Wrench, X } from "lucide-react";
import { confirmDialog, promptDialog } from "@/components/dialogs";
import { usePolling } from "@/lib/use-polling";
import { peekCache, putCache } from "@/lib/page-cache";
import { usePendingPatches } from "@/lib/optimistic";
import { PageSkeleton } from "@/app/dashboard/page-skeleton";
import { WhatsAppTodo } from "./whatsapp-todo";
import { OtaCountTodo } from "./ota-count-todo";
import { ROOM_STATUS, api, btnPrimary, btnSoft, shortDate, type RoomStatus } from "@/lib/hotel/ui";

interface BoardRoom {
  id: string;
  number: string;
  floor: string | null;
  status: RoomStatus;
  note: string | null;
  roomType: string;
  stay: { bookingId: string; guestName: string; guestPhone: string; checkIn: string; checkOut: string; guests: number; departing: boolean } | null;
  arrival: { bookingId: string; guestName: string } | null;
  // Airbnb / Booking.com ki booking — guest ka check-in yahan abhi baaki
  ota: OtaArrival | null;
}

interface OtaArrival {
  blockId: string;
  site: string;
  roomId: string;
  roomNumber: string;
  checkIn: string;
  checkOut: string;
  late: boolean;
}

// OTA guest ka check-in — booking form wahi room, dates aur woh OTA booking ke saath
const otaCheckInHref = (o: OtaArrival) =>
  `/dashboard/bookings?new=1&walkin=1&room=${o.roomId}&block=${o.blockId}&site=${encodeURIComponent(o.site)}&out=${o.checkOut}`;

interface Board {
  today: string;
  rooms: BoardRoom[];
  stats: { total: number; occupied: number; available: number; cleaning: number; maintenance: number; occupancy: number; arrivals: number; departures: number };
  arrivals: { bookingId: string; bookingNumber: string; guestName: string; guestPhone: string; roomNumber: string; checkIn: string; late: boolean; preCheckin?: boolean; arrivalTime?: string | null }[];
  otaArrivals: OtaArrival[];
  // Aaj kitchen ke liye — meal plan wale guests
  meals?: { breakfast: number; lunch: number; dinner: number };
  departures: { bookingId: string; guestName: string; roomNumber: string; checkOut: string; late: boolean }[];
}

// Front desk ka main page — saare rooms ek nazar mein
export default function RoomBoardPage() {
  const [board, setBoard] = useState<Board | null>(() => peekCache<Board>("hotel-board") ?? null);
  const [selected, setSelected] = useState<BoardRoom | null>(null);
  const [busy, setBusy] = useState(false);
  // Room number se dhoondo
  const [find, setFind] = useState("");

  const pendingPatches = usePendingPatches<BoardRoom>();

  const load = async () => {
    const r = await api<Board>("/hotel/api/board");
    if (r.ok) {
      const rooms = pendingPatches.apply(r.data.rooms);
      setBoard({ ...r.data, rooms });
      putCache("hotel-board", r.data);
      // Khule popup ka room bhi taaza karo
      setSelected((s) => (s ? rooms.find((x) => x.id === s.id) ?? null : s));
    }
  };
  usePolling(load, 20000);

  const setStatus = async (room: BoardRoom, status: RoomStatus) => {
    let note: string | null | undefined;
    if (status === "MAINTENANCE") {
      note = await promptDialog(`What is wrong in room ${room.number}?`, room.note ?? "", { confirmLabel: "Mark maintenance" });
      if (note === null) return;
    }
    // Board pe turant rang badle — server peeche se; galti pe wapas
    const patch = { status, ...(note !== undefined ? { note } : {}) } as Partial<BoardRoom>;
    pendingPatches.begin(room.id, patch);
    setBoard((b) => (b ? { ...b, rooms: pendingPatches.apply(b.rooms) } : b));
    setSelected((s) => (s && s.id === room.id ? { ...s, ...patch } : s));
    const r = await api("/hotel/api/rooms/status", "POST", { roomId: room.id, status, note });
    pendingPatches.end(room.id);
    if (!r.ok) toast.error(r.error);
    else toast.success(`Room ${room.number}: ${ROOM_STATUS[status].label}`);
    load();
  };

  const markNoShow = async (a: Board["arrivals"][number]) => {
    if (!(await confirmDialog(`${a.guestName} (Room ${a.roomNumber}) did not come? Mark as no-show. The room becomes free for others.`, { confirmLabel: "Mark no-show" }))) return;
    setBusy(true);
    const r = await api("/hotel/api/bookings/" + a.bookingId, "PATCH", { action: "noshow" });
    setBusy(false);
    if (!r.ok) return toast.error(r.error);
    toast.success(`${a.guestName}: marked no-show`);
    load();
  };

  if (!board) return <PageSkeleton />;

  if (board.rooms.length === 0) {
    return (
      <div>
        <h1 className="text-2xl font-bold text-gray-900 mb-1">Room board</h1>
        <p className="text-gray-500 mb-6">See every room at a glance</p>
        <div className="bg-white rounded-xl border border-gray-200 p-10 text-center">
          <BedDouble className="w-10 h-10 mx-auto text-gray-300 mb-3" strokeWidth={1.5} aria-hidden="true" />
          <p className="text-gray-600 mb-4">No rooms yet. Add your room types and rooms to start taking bookings.</p>
          <Link href="/dashboard/rooms" className={btnPrimary}>Set up rooms</Link>
        </div>
      </div>
    );
  }

  const { stats } = board;
  const term = find.trim().toLowerCase();
  const rooms = term
    ? board.rooms.filter((r) => r.number.toLowerCase().includes(term) || (r.stay?.guestName ?? "").toLowerCase().includes(term))
    : board.rooms;
  const floors = Array.from(new Set(rooms.map((r) => r.floor || ""))).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3 mb-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 mb-1">Room board</h1>
          <p className="text-gray-500 text-sm">Today, {shortDate(board.today)} · tap a room for actions</p>
        </div>
        <Link href="/dashboard/bookings?new=1" className={btnPrimary}>+ New booking</Link>
      </div>

      {/* Ginti */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
        <Stat label="Occupancy" value={`${stats.occupancy}%`} sub={`${stats.occupied} of ${stats.total - stats.maintenance} rooms`} tone="text-blue-700" />
        <Stat label="Available" value={stats.available} sub="ready to give" tone="text-green-700" />
        <Stat label="Arrivals today" value={stats.arrivals} sub="yet to check in" tone="text-indigo-700" />
        <Stat label="Departures today" value={stats.departures} sub="to check out" tone="text-amber-700" />
      </div>

      {/* Aaj aane / jaane wale */}
      {(board.arrivals.length > 0 || (board.otaArrivals ?? []).length > 0 || board.departures.length > 0) && (
        <div className="grid md:grid-cols-2 gap-4 mb-5">
          {(board.arrivals.length > 0 || (board.otaArrivals ?? []).length > 0) && (
            <div className="bg-white rounded-xl border border-gray-200 p-4">
              <h2 className="font-semibold text-gray-900 mb-2 flex items-center gap-2"><LogIn className="w-4 h-4 text-indigo-600" aria-hidden="true" /> Arrivals</h2>
              <ul className="divide-y">
                {board.arrivals.map((a) => (
                  <li key={a.bookingId} className="flex items-center gap-1">
                    <Link href={`/dashboard/bookings/${a.bookingId}`} className="flex-1 min-w-0 flex items-center justify-between gap-2 py-2 hover:bg-gray-50 rounded-lg px-1">
                      <span className="min-w-0">
                        <span className="block text-sm font-medium truncate">{a.guestName}</span>
                        <span className="block text-xs text-gray-500">
                          Room {a.roomNumber} · {a.bookingNumber}
                          {a.preCheckin && <span className="text-emerald-700 font-medium"> · ✓ Online check-in{a.arrivalTime ? ` · ~${a.arrivalTime}` : ""}</span>}
                        </span>
                      </span>
                      {a.late ? (
                        <span className="shrink-0 text-[11px] font-semibold rounded-full px-2 py-0.5 bg-red-100 text-red-700">Due {shortDate(a.checkIn)}</span>
                      ) : (
                        <span className="shrink-0 text-xs text-[#1558B0] font-medium">Check in →</span>
                      )}
                    </Link>
                    {/* Pichhle din aana tha, nahi aaya — ek click mein no-show, room khaali */}
                    {a.late && (
                      <button disabled={busy} onClick={() => markNoShow(a)} className="shrink-0 h-9 px-2.5 rounded-lg border border-red-200 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-60">
                        No-show
                      </button>
                    )}
                  </li>
                ))}
                {/* Airbnb / Booking.com se — naam yahan nahi aata, check-in pe bharo */}
                {(board.otaArrivals ?? []).map((o) => (
                  <li key={o.blockId}>
                    <Link href={otaCheckInHref(o)} className="flex items-center justify-between gap-2 py-2 hover:bg-gray-50 rounded-lg px-1">
                      <span className="min-w-0">
                        <span className="block text-sm font-medium truncate">{o.site} guest</span>
                        <span className="block text-xs text-gray-500">Room {o.roomNumber} · till {shortDate(o.checkOut)}{o.late ? ` · since ${shortDate(o.checkIn)}` : ""}</span>
                      </span>
                      <span className="shrink-0 text-xs text-[#1558B0] font-medium">Check in →</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {board.departures.length > 0 && (
            <div className="bg-white rounded-xl border border-gray-200 p-4">
              <h2 className="font-semibold text-gray-900 mb-2 flex items-center gap-2"><LogOut className="w-4 h-4 text-amber-600" aria-hidden="true" /> Departures</h2>
              <ul className="divide-y">
                {board.departures.map((d) => (
                  <li key={d.bookingId}>
                    <Link href={`/dashboard/bookings/${d.bookingId}`} className="flex items-center justify-between gap-2 py-2 hover:bg-gray-50 rounded-lg px-1">
                      <span className="min-w-0">
                        <span className="block text-sm font-medium truncate">{d.guestName}</span>
                        <span className="block text-xs text-gray-500">Room {d.roomNumber}</span>
                      </span>
                      {d.late ? (
                        <span className="text-[11px] font-semibold rounded-full px-2 py-0.5 bg-red-100 text-red-700">Was due {shortDate(d.checkOut)}</span>
                      ) : (
                        <span className="text-xs text-amber-700 font-medium">Check out →</span>
                      )}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* Meal plan wale guests — kitchen ko aaj kitne logon ka khana */}
      {board.meals && board.meals.breakfast + board.meals.lunch + board.meals.dinner > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 mb-5 text-sm text-amber-900 flex flex-wrap items-center gap-x-4 gap-y-1">
          <span className="font-semibold inline-flex items-center gap-1.5"><UtensilsCrossed className="w-4 h-4" aria-hidden="true" /> Meals today (meal plans)</span>
          <span>Breakfast <b>{board.meals.breakfast}</b></span>
          <span>Lunch <b>{board.meals.lunch}</b></span>
          <span>Dinner <b>{board.meals.dinner}</b></span>
        </div>
      )}

      <OtaCountTodo />
      <WhatsAppTodo />

      {/* Room number / guest se dhoondo */}
      <label className="relative block mb-3 max-w-sm">
        <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
        <input value={find} onChange={(e) => setFind(e.target.value)} placeholder="Search room number or guest" aria-label="Search room number or guest"
          className="w-full pl-9 pr-3 py-2.5 border border-gray-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#1E6FD9] bg-white" />
      </label>
      {term && rooms.length === 0 && <p className="text-sm text-gray-500 mb-3">No room matches &ldquo;{find}&rdquo;.</p>}

      {/* Rang ka matlab */}
      <div className="flex flex-wrap gap-3 mb-3 text-xs text-gray-600">
        {(Object.keys(ROOM_STATUS) as RoomStatus[]).map((s) => (
          <span key={s} className="inline-flex items-center gap-1.5">
            <span className={`w-2.5 h-2.5 rounded-full ${ROOM_STATUS[s].dot}`} /> {ROOM_STATUS[s].label}
          </span>
        ))}
      </div>

      {floors.map((floor) => (
        <div key={floor} className="mb-5">
          {floors.length > 1 && <h2 className="text-sm font-semibold text-gray-500 mb-2">{floor ? `Floor ${floor}` : "Other rooms"}</h2>}
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
            {rooms
              .filter((r) => (r.floor || "") === floor)
              .map((r) => (
                <button
                  key={r.id}
                  onClick={() => setSelected(r)}
                  className={`text-left border-2 rounded-xl p-3 min-h-[104px] transition hover:shadow-sm ${ROOM_STATUS[r.status].card}`}
                >
                  <div className="flex items-start justify-between gap-1">
                    <span className="font-bold text-lg text-gray-900">{r.number}</span>
                    <span className={`w-2.5 h-2.5 mt-2 rounded-full ${ROOM_STATUS[r.status].dot}`} aria-hidden="true" />
                  </div>
                  <p className="text-[11px] text-gray-500 truncate">{r.roomType}</p>
                  {r.stay ? (
                    <>
                      <p className="text-xs font-medium text-gray-800 truncate mt-1">{r.stay.guestName}</p>
                      <p className={`text-[11px] ${r.stay.departing ? "text-red-600 font-semibold" : "text-gray-500"}`}>
                        {r.stay.departing ? "Check-out due" : `Till ${shortDate(r.stay.checkOut)}`}
                      </p>
                    </>
                  ) : r.arrival ? (
                    <p className="text-[11px] text-indigo-700 font-medium mt-1 truncate">Arriving: {r.arrival.guestName}</p>
                  ) : r.ota ? (
                    <p className="text-[11px] text-purple-700 font-medium mt-1 truncate">{r.ota.site} guest · till {shortDate(r.ota.checkOut)}</p>
                  ) : (
                    <p className="text-[11px] text-gray-600 mt-1">{ROOM_STATUS[r.status].label}</p>
                  )}
                </button>
              ))}
          </div>
        </div>
      ))}

      {/* Room ke actions */}
      {selected && (
        <div className="fixed inset-0 bg-black/50 flex items-end sm:items-center justify-center z-50 sm:p-4" onClick={() => setSelected(null)}>
          <div className="bg-white rounded-t-2xl sm:rounded-2xl p-5 max-w-sm w-full max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between mb-3">
              <div>
                <h3 className="text-lg font-bold text-gray-900">Room {selected.number}</h3>
                <p className="text-sm text-gray-500">{selected.roomType}{selected.floor ? ` · Floor ${selected.floor}` : ""}</p>
              </div>
              <button onClick={() => setSelected(null)} className="w-9 h-9 -mr-2 flex items-center justify-center text-gray-500" aria-label="Close">
                <X className="w-5 h-5" />
              </button>
            </div>
            <span className={`inline-block text-xs font-semibold rounded-full px-2.5 py-1 mb-3 ${ROOM_STATUS[selected.status].badge}`}>
              {ROOM_STATUS[selected.status].label}
            </span>
            {selected.note && <p className="text-sm bg-gray-50 border rounded-lg p-2 mb-3">{selected.note}</p>}

            {selected.stay && (
              <div className="rounded-xl border p-3 mb-3 text-sm space-y-1">
                <p className="font-semibold">{selected.stay.guestName}</p>
                <p className="text-gray-600 flex items-center gap-1.5"><Phone className="w-3.5 h-3.5" aria-hidden="true" /> {selected.stay.guestPhone}</p>
                <p className="text-gray-600 flex items-center gap-1.5"><CalendarDays className="w-3.5 h-3.5" aria-hidden="true" /> {shortDate(selected.stay.checkIn)} → {shortDate(selected.stay.checkOut)}</p>
                <p className="text-gray-600 flex items-center gap-1.5"><Users className="w-3.5 h-3.5" aria-hidden="true" /> {selected.stay.guests} guest{selected.stay.guests === 1 ? "" : "s"}</p>
              </div>
            )}

            <div className="grid gap-2">
              {selected.stay && (
                <Link href={`/dashboard/bookings/${selected.stay.bookingId}`} className={`${btnPrimary} text-center`}>
                  Open stay · charges & check-out
                </Link>
              )}
              {selected.arrival && !selected.stay && (
                <Link href={`/dashboard/bookings/${selected.arrival.bookingId}`} className={`${btnPrimary} text-center`}>
                  Check in {selected.arrival.guestName}
                </Link>
              )}
              {selected.ota && !selected.stay && (
                <>
                  <p className="text-sm text-purple-800 bg-purple-50 border border-purple-200 rounded-lg p-2">
                    Booked on {selected.ota.site}: {shortDate(selected.ota.checkIn)} → {shortDate(selected.ota.checkOut)}
                  </p>
                  <Link href={otaCheckInHref(selected.ota)} className={`${btnPrimary} text-center`}>
                    Check in {selected.ota.site} guest
                  </Link>
                </>
              )}
              {selected.status === "AVAILABLE" && !selected.arrival && !selected.ota && (
                <Link href={`/dashboard/bookings?new=1&walkin=1&room=${selected.id}`} className={`${btnPrimary} text-center`}>
                  Walk-in check-in
                </Link>
              )}
              {selected.status === "AVAILABLE" && (
                <Link href={`/dashboard/bookings?new=1&room=${selected.id}`} className={`${btnSoft} text-center`}>
                  Book for later dates
                </Link>
              )}
              {(selected.status === "CLEANING" || selected.status === "MAINTENANCE") && (
                <button disabled={busy} onClick={() => setStatus(selected, "AVAILABLE")} className={`${btnPrimary} inline-flex items-center justify-center gap-2`}>
                  <Sparkle className="w-4 h-4" aria-hidden="true" /> Mark ready
                </button>
              )}
              {selected.status === "AVAILABLE" && (
                <button disabled={busy} onClick={() => setStatus(selected, "CLEANING")} className={btnSoft}>Needs cleaning</button>
              )}
              {selected.status !== "OCCUPIED" && selected.status !== "MAINTENANCE" && (
                <button disabled={busy} onClick={() => setStatus(selected, "MAINTENANCE")} className={`${btnSoft} inline-flex items-center justify-center gap-2`}>
                  <Wrench className="w-4 h-4" aria-hidden="true" /> Mark maintenance
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Stat({ label, value, sub, tone }: { label: string; value: string | number; sub: string; tone: string }) {
  return (
    <div className="bg-white rounded-xl border border-gray-200 p-4">
      <p className="text-xs text-gray-500">{label}</p>
      <p className={`text-2xl font-bold ${tone}`}>{value}</p>
      <p className="text-[11px] text-gray-400">{sub}</p>
    </div>
  );
}
