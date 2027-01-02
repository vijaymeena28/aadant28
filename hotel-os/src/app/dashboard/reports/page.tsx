"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { ClipboardList, FileSpreadsheet, Receipt } from "lucide-react";
import { PageSkeleton } from "@/app/dashboard/page-skeleton";
import { api, btnPrimary, btnSoft, inr, shortDate, peekApi } from "@/lib/hotel/ui";
import { DateFilter, type DateRange } from "../date-filter";
import { HourlyReport } from "./hourly-report";

// Reports — kamai (check-out hue bills), occupancy, average rate, source, payment ka tareeka, roz ka hisaab, GST Excel
interface Report {
  from: string;
  to: string;
  days: number;
  rooms: number;
  roomNightsSold: number;
  occupancy: number;
  bills: number;
  roomRevenue: number;
  tax: number;
  extras: number;
  // Advanced billing — meal plan ki kamai alag
  mealPlan?: number;
  advanced?: boolean;
  total: number;
  adr: number;
  revPar: number;
  pendingDue: number;
  roomService: { orders: number; total: number };
  received: number;
  byMethod: { method: string; amount: number }[];
  bySource: { source: string; label: string; bookings: number; revenue: number }[];
  daily: { day: string; occupied: number; occupancy: number; roomIncome: number; revenue: number; received: number }[];
}

const METHOD: Record<string, string> = { CASH: "Cash", UPI: "UPI", CARD: "Card", ONLINE: "Online (Razorpay)", OTHER: "Other" };

export default function ReportsPage() {
  const [range, setRange] = useState<DateRange>(null);
  const [r, setR] = useState<Report | null>(() => peekApi<Report>("/hotel/api/reports"));

  useEffect(() => {
    setR(null);
    const q = range ? `?from=${range.from}&to=${range.to}` : "";
    api<Report>(`/hotel/api/reports${q}`).then((res) => {
      if (res.ok) setR(res.data);
      else toast.error(res.error);
    });
  }, [range]);

  const q = r ? `from=${r.from}&to=${r.to}` : "";
  const maxRev = r ? Math.max(1, ...r.daily.map((d) => d.roomIncome)) : 1;

  const card = (label: string, value: string, sub?: string, tone = "text-gray-900") => (
    <div className="bg-white rounded-xl border border-gray-200 p-4">
      <p className="text-xs text-gray-500">{label}</p>
      <p className={`text-2xl font-bold ${tone}`}>{value}</p>
      {sub && <p className="text-[11px] text-gray-400 mt-0.5">{sub}</p>}
    </div>
  );

  return (
    <div className="max-w-6xl">
      <div className="flex flex-wrap items-end justify-between gap-3 mb-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 mb-1">Reports</h1>
          <p className="text-gray-500 text-sm">Income is counted on the check-out date of each bill. Empty filter = this month.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {r && (
            <a href={`/hotel/api/reports/gst?${q}`} className={`${btnPrimary} inline-flex items-center gap-2`}>
              <FileSpreadsheet className="w-4 h-4" aria-hidden="true" /> GST Excel
            </a>
          )}
          {r && (
            <Link href={`/dashboard/bills?${q}`} className={`${btnSoft} inline-flex items-center gap-2`}>
              <Receipt className="w-4 h-4" aria-hidden="true" /> Check-out bills
            </Link>
          )}
          <Link href="/dashboard/register" className={`${btnSoft} inline-flex items-center gap-2`}>
            <ClipboardList className="w-4 h-4" aria-hidden="true" /> Guest register
          </Link>
        </div>
      </div>

      <div className="mb-5"><DateFilter value={range} onChange={setRange} /></div>

      {!r ? (
        <PageSkeleton />
      ) : (
        <>
          <p className="text-sm text-gray-600 mb-3">{shortDate(r.from)} – {shortDate(r.to)} · {r.days} day{r.days === 1 ? "" : "s"} · {r.rooms} rooms</p>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
            {card("Total income (bills)", inr(r.total), `${r.bills} bill${r.bills === 1 ? "" : "s"}`, "text-[#1558B0]")}
            {card("Room revenue", inr(r.roomRevenue), r.advanced ? "room tariff only, after discount, without GST" : "after discount, without GST")}
            {r.advanced && card("Meal plan revenue", inr(r.mealPlan ?? 0), "meal plan part of the tariff, without GST")}
            {card("GST collected", inr(r.tax), "CGST + SGST")}
            {card("Room service & extras", inr(r.extras), `${r.roomService.orders} food orders · ${inr(r.roomService.total)}`)}
            {card("Occupancy", `${r.occupancy}%`, `${r.roomNightsSold} room-nights sold`, "text-green-700")}
            {card("Average room rate", inr(r.adr), "per night (ADR)")}
            {card("Revenue per room", inr(r.revPar), "per room per day (RevPAR)")}
            {card("Due from guests", inr(r.pendingDue), "checked out but not fully paid", r.pendingDue > 0 ? "text-red-600" : "text-gray-900")}
          </div>

          <div className="grid md:grid-cols-2 gap-4 mb-5">
            <section className="bg-white rounded-xl border border-gray-200 p-4">
              <h2 className="font-semibold text-gray-900 mb-2">Money received · {inr(r.received)}</h2>
              {r.byMethod.length === 0 ? (
                <p className="text-sm text-gray-500">No payments in these dates.</p>
              ) : (
                <table className="w-full text-sm">
                  <tbody className="divide-y">
                    {r.byMethod.map((m) => (
                      <tr key={m.method}><td className="py-2">{METHOD[m.method] ?? m.method}</td><td className="py-2 text-right font-medium">{inr(m.amount)}</td></tr>
                    ))}
                  </tbody>
                </table>
              )}
              <p className="text-xs text-gray-500 mt-2">A payment is counted on the day it was received.</p>
            </section>
            <section className="bg-white rounded-xl border border-gray-200 p-4">
              <h2 className="font-semibold text-gray-900 mb-2">Where bookings came from</h2>
              {r.bySource.length === 0 ? (
                <p className="text-sm text-gray-500">No bookings in these dates.</p>
              ) : (
                <table className="w-full text-sm">
                  <thead><tr className="text-left text-xs text-gray-500"><th className="py-1 font-medium">Source</th><th className="py-1 font-medium text-right">New bookings</th><th className="py-1 font-medium text-right">Income</th></tr></thead>
                  <tbody className="divide-y">
                    {r.bySource.map((s) => (
                      <tr key={s.source}><td className="py-2">{s.label}</td><td className="py-2 text-right">{s.bookings}</td><td className="py-2 text-right font-medium">{inr(s.revenue)}</td></tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>
          </div>

          <section className="bg-white rounded-xl border border-gray-200 p-4 overflow-x-auto">
            <h2 className="font-semibold text-gray-900 mb-2">Day by day</h2>
            <table className="w-full text-sm min-w-[720px]">
              <thead>
                <tr className="text-left text-xs text-gray-500">
                  <th className="py-1 font-medium">Day</th>
                  <th className="py-1 font-medium">Rooms occupied</th>
                  <th className="py-1 font-medium text-right">Room income</th>
                  <th className="py-1 w-1/5" aria-hidden="true" />
                  <th className="py-1 font-medium text-right">Bills closed</th>
                  <th className="py-1 font-medium text-right">Money received</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {r.daily.map((d) => (
                  <tr key={d.day}>
                    <td className="py-1.5">{new Date(`${d.day}T00:00:00Z`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" })}</td>
                    <td className="py-1.5">{d.occupied} / {r.rooms} <span className="text-gray-400">({d.occupancy}%)</span></td>
                    <td className="py-1.5 text-right font-medium">{d.roomIncome ? inr(d.roomIncome) : "—"}</td>
                    <td className="py-1.5 pl-3"><div className="h-2.5 rounded-full bg-[#E8F3FE]"><div className="h-2.5 rounded-full bg-[#1E6FD9]" style={{ width: `${(d.roomIncome / maxRev) * 100}%` }} /></div></td>
                    <td className="py-1.5 text-right">{d.revenue ? inr(d.revenue) : "—"}</td>
                    <td className="py-1.5 text-right font-medium text-green-700">{d.received ? inr(d.received) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <ul className="text-xs text-gray-500 mt-3 space-y-0.5">
              <li><b>Room income</b> — room rent of each night, shown on the night the guest stayed (after discount, without GST). Guests still in house are counted too.</li>
              <li><b>Bills closed</b> — full bill (room + extras + GST) of guests who checked out that day.</li>
              <li><b>Money received</b> — payments taken that day (advance, in between or at check-out).</li>
            </ul>
          </section>

          {/* Ghante wale stays — alag hissa, upar ki ginti mein nahi judta */}
          <HourlyReport from={r.from} to={r.to} />
        </>
      )}
    </div>
  );
}
