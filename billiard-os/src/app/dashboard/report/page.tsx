"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { ArrowDownRight, ArrowUpRight, ChevronLeft, ChevronRight, ClipboardList } from "lucide-react";
import { PageSkeleton } from "../page-skeleton";
import { WhatsAppIcon } from "@/components/landing/SocialButtons";
import type { DailyReport } from "@/lib/daily-report";
import { peekCache, putCache } from "@/lib/page-cache";

const inr = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;
const shift = (date: string, days: number) => new Date(Date.parse(date + "T00:00:00Z") + days * 86_400_000).toISOString().slice(0, 10);
const nice = (date: string) => new Date(date + "T00:00:00Z").toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

// Din ka hisaab — sale, payment ka tareeka, top dishes, pichhle hafte se tulna; WhatsApp pe share
export default function DailyReportPage() {
  // Aaj ki report pichhli baar ki (isi tab mein) turant — naya peeche se
  const [cached] = useState(() => peekCache<{ report: DailyReport; shareText: string; today: string }>("daily-report"));
  const [date, setDate] = useState<string | null>(cached?.report.date ?? null);
  const [today, setToday] = useState(cached?.today ?? "");
  const [data, setData] = useState<{ report: DailyReport; shareText: string } | null>(cached ? { report: cached.report, shareText: cached.shareText } : null);
  const [loading, setLoading] = useState(!cached);

  const load = useCallback(async (d: string | null) => {
    setLoading(true);
    try {
      const j = await (await fetch(`/billiard/api/report${d ? `?date=${d}` : ""}`)).json();
      if (j.success) {
        setData({ report: j.data.report, shareText: j.data.shareText });
        setToday(j.data.today);
        setDate(j.data.report.date);
        if (!d) putCache("daily-report", { report: j.data.report, shareText: j.data.shareText, today: j.data.today });
      } else toast.error(j.error);
    } catch {
      toast.error("Could not load the report");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load(new URLSearchParams(window.location.search).get("date"));
  }, [load]);

  if (!data || !date) return <PageSkeleton />;
  const r = data.report;
  const payRows = [
    ["Cash", r.payments.cash],
    ["UPI", r.payments.upi],
    ["Card", r.payments.card],
    ["Paid online", r.payments.online],
    ["Other", r.payments.other],
  ] as const;
  const maxPay = Math.max(1, ...payRows.map(([, v]) => v));

  return (
    <div className="max-w-3xl">
      <h1 className="text-2xl font-bold text-gray-900 mb-1 flex items-center gap-2">
        <ClipboardList className="w-6 h-6 text-sky-600" aria-hidden="true" /> Daily report
      </h1>
      <p className="text-gray-500 mb-4">Sales from bills settled on this day.</p>

      <div className="flex flex-wrap items-center gap-2 mb-5">
        <button onClick={() => load(shift(date, -1))} aria-label="Previous day" className="w-10 h-10 rounded-lg border bg-white flex items-center justify-center hover:bg-gray-50">
          <ChevronLeft className="w-5 h-5" />
        </button>
        <input
          type="date"
          value={date}
          max={today}
          onChange={(e) => e.target.value && load(e.target.value)}
          className="h-10 px-3 border rounded-lg text-sm bg-white"
          aria-label="Report date"
        />
        <button onClick={() => load(shift(date, 1))} disabled={date >= today} aria-label="Next day" className="w-10 h-10 rounded-lg border bg-white flex items-center justify-center hover:bg-gray-50 disabled:opacity-40">
          <ChevronRight className="w-5 h-5" />
        </button>
        <a
          href={`https://wa.me/?text=${encodeURIComponent(data.shareText)}`}
          target="_blank"
          rel="noopener noreferrer"
          className="ml-auto h-10 px-4 rounded-lg bg-[#25D366] hover:bg-[#1EBE5A] text-white text-sm font-semibold flex items-center gap-2"
        >
          <WhatsAppIcon className="w-4 h-4" /> Share on WhatsApp
        </a>
      </div>

      <div className={loading ? "opacity-60 pointer-events-none transition" : "transition"}>
        <section className="bg-white rounded-xl border p-5 sm:p-6 mb-4">
          <p className="text-sm text-gray-500">{r.dayName}, {nice(r.date)}</p>
          <div className="flex flex-wrap items-end gap-3 mt-1">
            <p className="text-4xl font-bold text-gray-900">{inr(r.sales)}</p>
            {r.changePct != null && (
              <span className={`mb-1 inline-flex items-center gap-1 text-sm font-semibold rounded-full px-2.5 py-1 ${r.changePct >= 0 ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700"}`}>
                {r.changePct >= 0 ? <ArrowUpRight className="w-4 h-4" aria-hidden="true" /> : <ArrowDownRight className="w-4 h-4" aria-hidden="true" />}
                {r.changePct >= 0 ? "+" : ""}{r.changePct}% vs last {r.dayName} ({inr(r.lastWeekSales)})
              </span>
            )}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-5">
            {[
              ["Bills", String(r.bills)],
              ["Average bill", inr(r.avgBill)],
              ["Orders", String(r.orders)],
              ["Cancelled", String(r.cancelled)],
            ].map(([l, v]) => (
              <div key={l} className="rounded-lg bg-gray-50 px-3 py-2.5">
                <p className="text-xs text-gray-500">{l}</p>
                <p className="text-lg font-bold text-gray-900">{v}</p>
              </div>
            ))}
          </div>
          {r.openTables > 0 && r.date === today && (
            <p className="mt-4 text-sm text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
              {r.openTables} table{r.openTables === 1 ? " is" : "s are"} still open — their bills are not in today&apos;s sales yet.
            </p>
          )}
        </section>

        <div className="grid md:grid-cols-2 gap-4">
          <section className="bg-white rounded-xl border p-5">
            <h2 className="font-semibold text-gray-900 mb-3">How customers paid</h2>
            <ul className="space-y-2.5">
              {payRows.map(([l, v]) => (
                <li key={l} className="text-sm">
                  <div className="flex justify-between mb-1">
                    <span className="text-gray-700">{l}</span>
                    <span className="font-semibold text-gray-900">{inr(v)}</span>
                  </div>
                  <div className="h-2 rounded-full bg-gray-100">
                    <div className="h-full rounded-full bg-[#1E6FD9]" style={{ width: `${(v / maxPay) * 100}%` }} />
                  </div>
                </li>
              ))}
            </ul>
            {(r.channels?.length ?? 0) > 1 && (
              <div className="mt-4 pt-3 border-t">
                <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Where the sales came from</p>
                <ul className="space-y-1">
                  {r.channels.map((c) => (
                    <li key={c.key} className="flex justify-between text-sm">
                      <span className="text-gray-700">{c.label} <span className="text-gray-400">· {c.bills} bills</span></span>
                      <span className="font-semibold text-gray-900">{inr(c.sales)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {(r.offerDiscount > 0 || r.otherDiscount > 0) && (
              <p className="text-xs text-gray-500 mt-4">
                Discounts given: offers {inr(r.offerDiscount)} · other {inr(r.otherDiscount)}
              </p>
            )}
          </section>

          <section className="bg-white rounded-xl border p-5">
            <h2 className="font-semibold text-gray-900 mb-3">Top dishes</h2>
            {r.topItems.length === 0 ? (
              <p className="text-sm text-gray-500">No orders on this day.</p>
            ) : (
              <ol className="divide-y">
                {r.topItems.map((t, i) => (
                  <li key={t.name} className="flex items-center gap-3 py-2 text-sm">
                    <span className="w-5 text-gray-400 font-semibold">{i + 1}</span>
                    <span className="flex-1 truncate text-gray-900">{t.name}</span>
                    <span className="text-gray-500">{t.qty} sold</span>
                    <span className="w-16 text-right font-semibold">{inr(t.revenue)}</span>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
