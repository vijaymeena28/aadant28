import Link from "next/link";
import { CalendarClock, Clock, PackageX } from "lucide-react";
import type { PrepForecast } from "@/lib/forecast";

const qty = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/\.?0+$/, ""));

// Dashboard — "Kal ki tayari": pichhle 4 din (jaise 4 Sunday) ke average se
export function PrepCard({ f }: { f: PrepForecast }) {
  return (
    <section className="bg-white rounded-xl border border-gray-200 p-5 sm:p-6 mb-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2 mb-4">
        <h2 className="font-semibold text-gray-900 flex items-center gap-2">
          <CalendarClock className="w-5 h-5 text-teal-600" aria-hidden="true" /> Prep for tomorrow ({f.dayName})
        </h2>
        <span className="text-xs text-gray-500">
          {f.basedOn > 0 ? `Based on the last ${f.basedOn} ${f.dayName}${f.basedOn > 1 ? "s" : ""}` : "Not enough data yet"}
        </span>
      </div>

      {f.basedOn === 0 ? (
        <p className="text-sm text-gray-500">No orders on recent {f.dayName}s yet — the forecast appears after a few weeks of orders.</p>
      ) : (
        <div className="grid md:grid-cols-[auto_1fr] gap-5">
          <div className="flex md:flex-col gap-3">
            <div className="rounded-xl bg-teal-50 px-4 py-3">
              <p className="text-xs text-teal-800">Expected orders</p>
              <p className="text-3xl font-bold text-gray-900">~{f.orders}</p>
            </div>
            {f.busiest && (
              <div className="rounded-xl bg-gray-50 px-4 py-3">
                <p className="text-xs text-gray-600 flex items-center gap-1"><Clock className="w-3.5 h-3.5" aria-hidden="true" /> Busiest</p>
                <p className="font-semibold text-gray-900">{f.busiest}</p>
              </div>
            )}
          </div>

          <div>
            <p className="text-sm font-semibold text-gray-700 mb-2">Keep ready</p>
            <ul className="grid sm:grid-cols-2 gap-x-6 gap-y-1.5">
              {f.items.map((i) => (
                <li key={i.name} className="flex justify-between text-sm border-b border-dashed border-gray-100 pb-1">
                  <span className="truncate text-gray-800">{i.name}</span>
                  <span className="font-semibold text-gray-900 ml-3">~{i.qty}</span>
                </li>
              ))}
            </ul>

            {f.stock.length > 0 && (
              <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3">
                <p className="text-sm font-semibold text-amber-900 flex items-center gap-1.5 mb-1.5">
                  <PackageX className="w-4 h-4" aria-hidden="true" /> May run short
                </p>
                <ul className="text-sm text-amber-900 space-y-0.5">
                  {f.stock.map((s) => (
                    <li key={s.name}>
                      <b>{s.name}</b>: {qty(s.have)} {s.unit} left, ~{qty(s.need)} {s.unit} needed
                    </li>
                  ))}
                </ul>
                <Link href="/dashboard/inventory" className="inline-block mt-2 text-sm font-semibold text-[#1E6FD9]">Open inventory →</Link>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
