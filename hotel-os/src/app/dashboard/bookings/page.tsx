"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { CalendarDays, Clock, Search } from "lucide-react";
import { usePolling } from "@/lib/use-polling";
import { peekCache, putCache } from "@/lib/page-cache";
import { PageSkeleton } from "@/app/dashboard/page-skeleton";
import { BOOKING_STATUS, api, btnPrimary, inr, shortDate, type BookingStatus } from "@/lib/hotel/ui";
import { BookingForm } from "./booking-form";
import { RequestsTab } from "./requests";
import { REQUESTS_EVENT, type RequestCounts } from "../request-alerts";
import { DateFilter, dayHeading, groupByDay, rangeQuery, type DateRange } from "../date-filter";

interface Row {
  id: string;
  bookingNumber: string;
  status: BookingStatus;
  source: string;
  guestName: string;
  guestPhone: string;
  roomNumber: string;
  roomType: string;
  checkIn: string;
  checkOut: string;
  nights: number;
  adults: number;
  children: number;
  total: number;
  paid: number;
  due: number;
}

const VIEWS = [
  // QR se aayi requests (reception wala booking QR)
  { key: "requests", label: "Online requests" },
  { key: "arrivals", label: "Upcoming" },
  { key: "inhouse", label: "In house" },
  { key: "past", label: "Checked out" },
  { key: "cancelled", label: "Cancelled" },
] as const;

export default function BookingsPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Bookings />
    </Suspense>
  );
}

function Bookings() {
  const router = useRouter();
  const params = useSearchParams();
  // ?tab=requests — alert / sidebar se seedha requests
  const [view, setView] = useState<string>(() => (params.get("tab") === "requests" ? "requests" : "arrivals"));
  const [counts, setCounts] = useState<RequestCounts>({ pending: 0, toConfirm: 0, service: 0 });
  useEffect(() => {
    const on = (e: Event) => setCounts((e as CustomEvent<RequestCounts>).detail);
    window.addEventListener(REQUESTS_EVENT, on);
    return () => window.removeEventListener(REQUESTS_EVENT, on);
  }, []);
  useEffect(() => {
    if (params.get("tab") === "requests") setView("requests");
  }, [params]);
  const isRequests = view === "requests";
  const [q, setQ] = useState("");
  const [range, setRange] = useState<DateRange>(null);
  const cacheKey = `hotel-bookings:${view}`;
  const [data, setData] = useState<{ bookings: Row[]; today: string } | null>(() => peekCache(cacheKey) ?? null);
  const [loading, setLoading] = useState(true);

  // Ghante wale stay chalu hain? (tab hi "Hourly booking" button)
  const [hourlyOn, setHourlyOn] = useState(() => peekCache<boolean>("hotel-hourly-on") ?? false);
  useEffect(() => {
    api<{ enabled: boolean }>("/hotel/api/hourly/settings").then((r) => {
      if (!r.ok) return;
      setHourlyOn(r.data.enabled);
      putCache("hotel-hourly-on", r.data.enabled);
    });
  }, []);

  // ?new=1 (sidebar / room board se) — form khula
  const showForm = params.get("new") === "1";
  const closeForm = () => router.replace("/dashboard/bookings");

  const load = async () => {
    const r = await api<{ bookings: Row[]; today: string }>(`/hotel/api/bookings?view=${view}&q=${encodeURIComponent(q.trim())}${rangeQuery(range)}`);
    if (r.ok) {
      setData(r.data);
      if (!q.trim() && !range) putCache(cacheKey, r.data);
    }
    setLoading(false);
  };
  usePolling(load, 30000, { key: `${view}|${q}|${rangeQuery(range)}`, enabled: !isRequests });

  const today = data?.today ?? new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10);

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3 mb-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 mb-1">Bookings</h1>
          <p className="text-gray-500 text-sm">Reservations, guests in house and past stays</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {/* Ghante wala stay — sirf jab owner ne chalu kiya ho (alag page, ye list nahi badalti) */}
          {hourlyOn && (
            <Link href="/dashboard/hourly?new=1" className="px-4 py-2.5 border-2 border-[#1E6FD9] text-[#1558B0] hover:bg-[#E8F3FE] font-semibold rounded-lg text-sm inline-flex items-center gap-1.5">
              <Clock className="w-4 h-4" aria-hidden="true" /> Hourly booking
            </Link>
          )}
          <Link href="/dashboard/bookings?new=1" className={btnPrimary}>+ New booking</Link>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-3 mb-4">
        <div role="tablist" aria-label="Bookings" className="flex gap-1 bg-gray-100 rounded-xl p-1 overflow-x-auto">
          {VIEWS.map((v) => (
            <button
              key={v.key}
              role="tab"
              aria-selected={view === v.key}
              onClick={() => {
                setView(v.key);
                setData(peekCache(`hotel-bookings:${v.key}`) ?? null);
                setLoading(true);
              }}
              className={`px-3 py-2 rounded-lg text-sm font-medium whitespace-nowrap ${view === v.key ? "bg-white shadow-sm text-gray-900" : "text-gray-600"}`}
            >
              {v.label}
              {v.key === "requests" && counts.pending + counts.toConfirm > 0 && (
                <span className="ml-1.5 inline-flex min-w-5 h-5 px-1.5 items-center justify-center rounded-full bg-red-500 text-white text-[11px] font-bold">
                  {counts.pending + counts.toConfirm}
                </span>
              )}
            </button>
          ))}
        </div>
        {!isRequests && <label className="relative flex-1">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search name, phone, room or BK number"
            aria-label="Search bookings"
            className="w-full pl-9 pr-3 py-2.5 border border-gray-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#1E6FD9]"
          />
        </label>}
        {!isRequests && <DateFilter value={range} onChange={setRange} />}
      </div>

      {isRequests ? (
        <RequestsTab />
      ) : !data && loading ? (
        <PageSkeleton />
      ) : !data || data.bookings.length === 0 ? (
        <div className="bg-white rounded-xl border border-gray-200 p-10 text-center">
          <CalendarDays className="w-10 h-10 mx-auto text-gray-300 mb-3" strokeWidth={1.5} aria-hidden="true" />
          <p className="text-gray-500">{q ? "No bookings match your search." : "No bookings here yet."}</p>
        </div>
      ) : (
        groupByDay(data.bookings, (b) => (view === "past" ? b.checkOut : b.checkIn)).map((g) => (
        <div key={g.day} className="mb-4">
        <p className="text-xs font-semibold uppercase tracking-wide text-gray-500 mb-1.5">
          {dayHeading(g.day)} · {view === "past" ? "checked out" : "check-in"} · {g.rows.length}
        </p>
        <div className="bg-white rounded-xl border border-gray-200 divide-y">
          {g.rows.map((b) => (
            <Link key={b.id} href={`/dashboard/bookings/${b.id}`} className="flex flex-wrap sm:flex-nowrap items-center gap-3 p-4 hover:bg-gray-50">
              <div className="w-14 h-14 rounded-xl bg-[#E8F3FE] text-[#1558B0] flex flex-col items-center justify-center shrink-0">
                <span className="text-[10px] uppercase">Room</span>
                <span className="font-bold leading-tight">{b.roomNumber}</span>
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-gray-900 truncate">
                  {b.guestName} <span className="text-xs font-normal text-gray-500">· {b.bookingNumber}</span>
                </p>
                <p className="text-sm text-gray-600">
                  {shortDate(b.checkIn)} → {shortDate(b.checkOut)} · {b.nights} night{b.nights === 1 ? "" : "s"} · {b.roomType}
                </p>
                <p className="text-xs text-gray-500">{b.guestPhone} · {b.adults + b.children} guest{b.adults + b.children === 1 ? "" : "s"}</p>
              </div>
              <div className="text-right ml-auto">
                <span className={`inline-block text-[11px] font-semibold rounded-full px-2 py-0.5 ${BOOKING_STATUS[b.status].badge}`}>
                  {b.status === "RESERVED" && b.checkIn < today ? "Overdue" : BOOKING_STATUS[b.status].label}
                </span>
                <p className="text-sm font-semibold text-gray-900 mt-1">{inr(b.total)}</p>
                {b.due > 0.5 && b.status !== "CANCELLED" && b.status !== "NO_SHOW" ? (
                  <p className="text-xs text-red-600">Due {inr(b.due)}</p>
                ) : b.paid > 0 ? (
                  <p className="text-xs text-green-700">Paid {inr(b.paid)}</p>
                ) : null}
              </div>
            </Link>
          ))}
        </div>
        </div>
        ))
      )}

      {showForm && (
        <BookingForm
          today={today}
          initialRoomId={params.get("room")}
          initialWalkIn={params.get("walkin") === "1"}
          initialBlock={params.get("block") ? { id: params.get("block")!, site: params.get("site") || "Other site", checkOut: params.get("out") || "" } : null}
          initialSource={params.get("source")}
          onClose={closeForm}
        />
      )}
    </div>
  );
}
