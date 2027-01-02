"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { FileSpreadsheet, Link2, MessageCircle, Printer, Receipt, Search, Users } from "lucide-react";
import { usePolling } from "@/lib/use-polling";
import { peekCache, putCache } from "@/lib/page-cache";
import { PageSkeleton } from "@/app/dashboard/page-skeleton";
import { api, inr, shortDate } from "@/lib/hotel/ui";
import { sendWhatsApp } from "@/lib/hotel/wa-share";
import { DateFilter, dayHeading, groupByDay, rangeQuery, type DateRange } from "../date-filter";

// Saare bill ek jagah — dhoondho, print karo, WhatsApp pe bhejo, link copy karo.
// "Print list" / "Excel" — chuni hui dates ki poori list (din ki check-out report)

interface Bill {
  id: string;
  billNumber: string | null;
  bookingNumber: string;
  status: string;
  guestName: string;
  guestPhone: string;
  roomNumber: string;
  roomType: string;
  checkIn: string;
  checkOut: string;
  day: string;
  nights: number;
  total: number;
  paid: number;
  due: number;
  groupId: string | null;
}

interface GroupBill {
  id: string;
  billNumber: string;
  groupNumber: string;
  name: string;
  companyName: string | null;
  rooms: number;
}

interface Data {
  bills: Bill[];
  groups: GroupBill[];
  totals: { count: number; total: number; paid: number; due: number };
  readOnly?: boolean;
}

const VIEWS = [
  { key: "final", label: "Final bills" },
  { key: "running", label: "Running (in house)" },
  { key: "due", label: "Payment due" },
] as const;

const action = "inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border text-sm font-medium";

export default function BillsPage() {
  const [view, setView] = useState<string>("final");
  const [q, setQ] = useState("");
  const [range, setRange] = useState<DateRange>(null);
  // Reports page se aaye (?from=&to=) — wahi dates chuni hui; filter ko naye value se dobara banao
  const [filterKey, setFilterKey] = useState(0);
  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    const from = p.get("from") || "";
    const to = p.get("to") || "";
    const ok = /^\d{4}-\d{2}-\d{2}$/;
    if (ok.test(from) && ok.test(to) && from <= to) {
      setRange({ from, to });
      setFilterKey(1);
    }
  }, []);
  const cacheKey = `hotel-bills:${view}`;
  const [data, setData] = useState<Data | null>(() => peekCache(cacheKey) ?? null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    const r = await api<Data>(`/hotel/api/bills?view=${view}&q=${encodeURIComponent(q.trim())}${rangeQuery(range)}`);
    if (r.ok) {
      setData(r.data);
      if (!q.trim() && !range) putCache(cacheKey, r.data);
    } else toast.error(r.error);
    setLoading(false);
  };
  usePolling(load, 60000, { key: `${view}|${q}|${rangeQuery(range)}` });

  const copyLink = async (id: string) => {
    const r = await api<{ url: string }>("/hotel/api/bills", "POST", { id });
    if (!r.ok) return toast.error(r.error);
    try {
      await navigator.clipboard.writeText(r.data.url);
      toast.success("Bill link copied");
    } catch {
      // Clipboard band (http / purana browser) — link dikha do
      toast(r.data.url, { duration: 20000 });
    }
  };

  const running = view === "running";
  const hasBills = !!data && data.bills.length > 0;
  const listTitle = running ? "Guests in house" : view === "due" ? "Payment due" : "Check-out report";
  const listDates = range ? (range.from === range.to ? shortDate(range.from) : `${shortDate(range.from)} – ${shortDate(range.to)}`) : "All dates";

  return (
    <div>
      <style>{`@media print { aside, .no-print, [data-sonner-toaster] { display: none !important } main { margin: 0 !important; padding: 0 !important } @page { size: A4 landscape; margin: 8mm } }`}</style>

      {/* Sirf print mein — poori list ek table mein */}
      {hasBills && (
        <div className="hidden print:block">
          <h2 className="text-lg font-bold mb-2">{listTitle} · {listDates}</h2>
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="text-left border-b border-gray-400">
                {["#", running ? "Check-in" : "Checked out", "Bill no.", "Guest", "Mobile", "Room", "Stay", "Nights"].map((h) => (
                  <th key={h} className="px-1.5 py-1 font-semibold">{h}</th>
                ))}
                {["Bill total", "Received", "Due"].map((h) => (
                  <th key={h} className="px-1.5 py-1 font-semibold text-right">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.bills.map((b, i) => (
                <tr key={b.id} className="border-b border-gray-200">
                  <td className="px-1.5 py-1">{i + 1}</td>
                  <td className="px-1.5 py-1 whitespace-nowrap">{shortDate(b.day)}</td>
                  <td className="px-1.5 py-1 whitespace-nowrap">{b.billNumber ?? "Running"}</td>
                  <td className="px-1.5 py-1">{b.guestName}</td>
                  <td className="px-1.5 py-1">{b.guestPhone}</td>
                  <td className="px-1.5 py-1">{b.roomNumber}</td>
                  <td className="px-1.5 py-1 whitespace-nowrap">{shortDate(b.checkIn)} → {shortDate(b.checkOut)}</td>
                  <td className="px-1.5 py-1">{b.nights}</td>
                  <td className="px-1.5 py-1 text-right">{inr(b.total)}</td>
                  <td className="px-1.5 py-1 text-right">{inr(b.paid)}</td>
                  <td className="px-1.5 py-1 text-right">{b.due > 0.5 ? inr(b.due) : "—"}</td>
                </tr>
              ))}
              <tr className="font-bold border-t border-gray-400">
                <td className="px-1.5 py-1.5" colSpan={8}>Total · {data.totals.count} {running ? "guest" : "bill"}{data.totals.count === 1 ? "" : "s"}</td>
                <td className="px-1.5 py-1.5 text-right">{inr(data.totals.total)}</td>
                <td className="px-1.5 py-1.5 text-right">{inr(data.totals.paid)}</td>
                <td className="px-1.5 py-1.5 text-right">{inr(data.totals.due)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      )}

      <div className="no-print">
      <div className="flex flex-wrap items-end justify-between gap-3 mb-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 mb-1">Bills</h1>
          <p className="text-gray-500 text-sm">Find any bill, print it or send it on WhatsApp. Choose a date to print that day&apos;s check-out report.</p>
        </div>
        {hasBills && (
          <div className="flex flex-wrap gap-2">
            <button onClick={() => window.print()} className={`${action} border-gray-200 bg-white hover:bg-gray-50`}>
              <Printer className="w-4 h-4" aria-hidden="true" /> Print list
            </button>
            <a href={`/hotel/api/bills?view=${view}&q=${encodeURIComponent(q.trim())}${rangeQuery(range)}&format=xlsx`} className={`${action} border-gray-200 bg-white hover:bg-gray-50`}>
              <FileSpreadsheet className="w-4 h-4" aria-hidden="true" /> Excel
            </a>
          </div>
        )}
      </div>

      <div className="flex flex-col sm:flex-row gap-3 mb-4">
        <div role="tablist" aria-label="Bills" className="flex gap-1 bg-gray-100 rounded-xl p-1 overflow-x-auto">
          {VIEWS.map((v) => (
            <button
              key={v.key}
              role="tab"
              aria-selected={view === v.key}
              onClick={() => {
                setView(v.key);
                setData(peekCache(`hotel-bills:${v.key}`) ?? null);
                setLoading(true);
              }}
              className={`px-3 py-2 rounded-lg text-sm font-medium whitespace-nowrap ${view === v.key ? "bg-white shadow-sm text-gray-900" : "text-gray-600"}`}
            >
              {v.label}
            </button>
          ))}
        </div>
        <label className="relative flex-1">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search bill no., name, phone or room"
            aria-label="Search bills"
            className="w-full pl-9 pr-3 py-2.5 border border-gray-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#1E6FD9]"
          />
        </label>
        <DateFilter key={filterKey} value={range} onChange={setRange} />
      </div>

      {data && data.totals.count > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4">
          {[
            { label: running ? "Guests in house" : "Bills", value: String(data.totals.count) },
            { label: running ? "Bill so far" : "Billed", value: inr(data.totals.total) },
            { label: "Received", value: inr(data.totals.paid), cls: "text-green-700" },
            { label: "Due", value: inr(data.totals.due), cls: data.totals.due > 0.5 ? "text-red-600" : "text-gray-900" },
          ].map((c) => (
            <div key={c.label} className="bg-white rounded-xl border border-gray-200 p-3">
              <p className="text-xs text-gray-500">{c.label}</p>
              <p className={`text-lg font-bold ${c.cls ?? "text-gray-900"}`}>{c.value}</p>
            </div>
          ))}
        </div>
      )}

      {/* Company / group bill */}
      {data && data.groups.length > 0 && (
        <div className="mb-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-gray-500 mb-1.5">Group bills</p>
          <div className="bg-white rounded-xl border border-gray-200 divide-y">
            {data.groups.map((g) => (
              <div key={g.id} className="flex flex-wrap items-center gap-3 p-4">
                <div className="w-12 h-12 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center shrink-0">
                  <Users className="w-5 h-5" aria-hidden="true" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-gray-900 truncate">
                    {g.companyName || g.name} <span className="text-xs font-normal text-gray-500">· {g.billNumber} · {g.groupNumber}</span>
                  </p>
                  <p className="text-sm text-gray-600">{g.rooms} room{g.rooms === 1 ? "" : "s"} in this list</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <a href={`/hotel/print/group-bill/${g.id}`} target="_blank" rel="noreferrer" className={`${action} border-gray-200 hover:bg-gray-50`}>
                    <Printer className="w-4 h-4" aria-hidden="true" /> Print
                  </a>
                  {!data.readOnly && <Link href={`/dashboard/groups/${g.id}`} className={`${action} border-gray-200 hover:bg-gray-50`}>Open</Link>}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {!data && loading ? (
        <PageSkeleton />
      ) : !data || data.bills.length === 0 ? (
        <div className="bg-white rounded-xl border border-gray-200 p-10 text-center">
          <Receipt className="w-10 h-10 mx-auto text-gray-300 mb-3" strokeWidth={1.5} aria-hidden="true" />
          <p className="text-gray-500">
            {q || range ? "No bills match your search." : view === "due" ? "No pending payments." : running ? "No guests in house right now." : "No bills yet."}
          </p>
        </div>
      ) : (
        groupByDay(data.bills, (b) => b.day).map((g) => (
          <div key={g.day} className="mb-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-gray-500 mb-1.5">
              {dayHeading(g.day)} · {running ? "check-in" : "check-out"} · {g.rows.length}
            </p>
            <div className="bg-white rounded-xl border border-gray-200 divide-y">
              {g.rows.map((b) => (
                <div key={b.id} className="flex flex-wrap lg:flex-nowrap items-center gap-3 p-4">
                  <div className="w-14 h-14 rounded-xl bg-[#E8F3FE] text-[#1558B0] flex flex-col items-center justify-center shrink-0">
                    <span className="text-[10px] uppercase">Room</span>
                    <span className="font-bold leading-tight">{b.roomNumber}</span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-gray-900 truncate">
                      {b.guestName}{" "}
                      <span className="text-xs font-normal text-gray-500">· {b.billNumber ?? "Running bill"} · {b.bookingNumber}</span>
                    </p>
                    <p className="text-sm text-gray-600">
                      {shortDate(b.checkIn)} → {shortDate(b.checkOut)} · {b.nights} night{b.nights === 1 ? "" : "s"} · {b.roomType}
                    </p>
                    <p className="text-xs text-gray-500">{b.guestPhone}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-semibold text-gray-900">{inr(b.total)}</p>
                    {b.due > 0.5 ? (
                      <p className="text-xs text-red-600">Due {inr(b.due)}</p>
                    ) : b.due < -0.5 ? (
                      <p className="text-xs text-amber-700">Refund {inr(-b.due)}</p>
                    ) : (
                      <p className="text-xs text-green-700">Paid</p>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2 w-full lg:w-auto">
                    <a href={`/hotel/print/bill/${b.id}`} target="_blank" rel="noreferrer" className={`${action} border-gray-200 hover:bg-gray-50`}>
                      <Printer className="w-4 h-4" aria-hidden="true" /> Print
                    </a>
                    <button onClick={() => sendWhatsApp(b.id, "bill")} className={`${action} border-green-200 bg-green-50 text-green-800 hover:bg-green-100`}>
                      <MessageCircle className="w-4 h-4" aria-hidden="true" /> WhatsApp
                    </button>
                    <button onClick={() => copyLink(b.id)} className={`${action} border-gray-200 hover:bg-gray-50`} aria-label={`Copy bill link for ${b.guestName}`}>
                      <Link2 className="w-4 h-4" aria-hidden="true" /> Link
                    </button>
                    {!data.readOnly && (
                      <Link href={`/dashboard/bookings/${b.id}`} className={`${action} border-gray-200 hover:bg-gray-50`}>
                        {b.due > 0.5 ? "Collect" : "Open"}
                      </Link>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))
      )}
      </div>
    </div>
  );
}
