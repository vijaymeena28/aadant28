"use client";

import { useEffect, useState } from "react";
import { api, inr, shortDate } from "@/lib/hotel/ui";
import { istTime } from "@/lib/hotel/hourly-calc";

// Reports page ka "Hourly stays" hissa — upar ki purani reports isse nahi badalti.
// Har din: kitne ghante wale stays, kaunsa room kitni baar, kab-kab, kisko, kitne ka.
interface Item { stayNumber: string; guest: string; start: string; end: string; length: string; status: string; amount: number; bill: number }
interface RoomDay { roomId: string; roomNumber: string; roomType: string; items: Item[]; income: number }
interface Day { day: string; stays: number; rooms: number; multi: number; income: number; billed: number; roomList: RoomDay[] }
interface HourlyReportData {
  from: string;
  to: string;
  enabled: boolean;
  totals: { stays: number; roomDays: number; multi: number; income: number; gst: number; billed: number; bills: number };
  days: Day[];
}

const STATUS_TONE: Record<string, string> = { "Checked out": "text-green-700", "In house": "text-blue-800", Upcoming: "text-indigo-700" };
const dayText = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

export function HourlyReport({ from, to }: { from: string; to: string }) {
  const [r, setR] = useState<HourlyReportData | null>(null);
  const [day, setDay] = useState<string | null>(null);

  useEffect(() => {
    let stale = false;
    setR(null);
    api<HourlyReportData>(`/hotel/api/hourly/report?from=${from}&to=${to}`).then((res) => {
      if (stale || !res.ok) return;
      setR(res.data);
      // Pehle se sabse naya din jisme stays hain
      setDay(res.data.days.length ? res.data.days[res.data.days.length - 1].day : null);
    });
    return () => {
      stale = true;
    };
  }, [from, to]);

  // Hourly band hai aur kabhi koi stay nahi — kuch mat dikhao (purani report jaisi thi waisi)
  if (!r || (!r.enabled && r.totals.stays === 0)) return null;
  const sel = r.days.find((d) => d.day === day) ?? null;

  const card = (label: string, value: string, sub?: string, tone = "text-gray-900") => (
    <div className="bg-white rounded-xl border border-gray-200 p-4">
      <p className="text-xs text-gray-500">{label}</p>
      <p className={`text-2xl font-bold ${tone}`}>{value}</p>
      {sub && <p className="text-[11px] text-gray-400 mt-0.5">{sub}</p>}
    </div>
  );

  return (
    <section className="mt-8">
      <h2 className="text-xl font-bold text-gray-900 mb-1">Hourly stays</h2>
      <p className="text-sm text-gray-500 mb-3">
        Rooms given by the hour, {shortDate(r.from)} – {shortDate(r.to)}. Kept apart from the room figures above. A stay is counted on the day the guest came.
      </p>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
        {card("Hourly stays", String(r.totals.stays), `${r.totals.bills} bill${r.totals.bills === 1 ? "" : "s"} · ${inr(r.totals.billed)} with GST`)}
        {card("Rooms given 2+ times in a day", String(r.totals.multi), "room-days", "text-[#1558B0]")}
        {card("Hourly room income", inr(r.totals.income), "after discount, without GST · in house counted", "text-green-700")}
        {card("GST on hourly bills", inr(r.totals.gst), "CGST + SGST")}
      </div>

      {r.days.length === 0 ? (
        <p className="bg-white rounded-xl border border-gray-200 p-4 text-sm text-gray-500">No hourly stays in these dates.</p>
      ) : (
        <>
          <section className="bg-white rounded-xl border border-gray-200 p-4 mb-4">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h3 className="font-semibold text-gray-900">Room by room</h3>
              <label className="text-sm text-gray-600 flex items-center gap-2">
                Day
                <select value={day ?? ""} onChange={(e) => setDay(e.target.value)} className="h-10 px-3 border border-gray-300 rounded-lg text-sm bg-white">
                  {[...r.days].reverse().map((d) => (
                    <option key={d.day} value={d.day}>{dayText(d.day)} · {d.stays} stay{d.stays === 1 ? "" : "s"}</option>
                  ))}
                </select>
              </label>
            </div>
            {sel && (
              <>
                {sel.roomList.some((x) => x.items.length > 1) && (
                  <div className="rounded-xl bg-[#E8F3FE] border border-blue-200 text-[#0B2545] p-3 mb-3 text-sm space-y-0.5">
                    {sel.roomList
                      .filter((x) => x.items.length > 1)
                      .map((x) => (
                        <p key={x.roomId}>
                          <b>Room {x.roomNumber}</b> was given {x.items.length} times on {shortDate(sel.day)}: {x.items.map((i) => `${istTime(i.start)} – ${istTime(i.end)}`).join(", ")}.
                        </p>
                      ))}
                  </div>
                )}
                <div className="overflow-x-auto">
                  <table className="w-full text-sm min-w-[680px]">
                    <thead>
                      <tr className="text-left text-xs text-gray-500 border-b">
                        <th className="py-2 pr-3 font-medium w-[15%]">Room</th>
                        <th className="py-2 pr-3 font-medium w-[12%]">Bookings</th>
                        <th className="py-2 pr-3 font-medium">Time and guest</th>
                        <th className="py-2 font-medium text-right w-[14%]">Income</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {sel.roomList.map((x) => (
                        <tr key={x.roomId} className="align-top">
                          <td className="py-2 pr-3">
                            <p className="font-semibold text-gray-900">Room {x.roomNumber}</p>
                            <p className="text-xs text-gray-500">{x.roomType}</p>
                          </td>
                          <td className={`py-2 pr-3 font-semibold ${x.items.length > 1 ? "text-[#1558B0]" : "text-gray-900"}`}>
                            {x.items.length} booking{x.items.length === 1 ? "" : "s"}
                          </td>
                          <td className="py-2 pr-3">
                            {x.items.map((i) => (
                              <p key={i.stayNumber} className="py-0.5">
                                <span className="font-medium">{istTime(i.start)} – {istTime(i.end)}</span> · {i.guest} · {i.length} ·{" "}
                                <span className={`font-medium ${STATUS_TONE[i.status] ?? "text-gray-700"}`}>{i.status}</span>
                                <span className="text-gray-500"> · {i.stayNumber}</span>
                              </p>
                            ))}
                          </td>
                          <td className="py-2 text-right font-semibold">{inr(x.income)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </section>

          <section className="bg-white rounded-xl border border-gray-200 p-4 overflow-x-auto">
            <h3 className="font-semibold text-gray-900 mb-2">Day by day (hourly)</h3>
            <table className="w-full text-sm min-w-[600px]">
              <thead>
                <tr className="text-left text-xs text-gray-500">
                  <th className="py-1 font-medium">Day</th>
                  <th className="py-1 font-medium text-right">Hourly stays</th>
                  <th className="py-1 font-medium text-right">Rooms used</th>
                  <th className="py-1 font-medium text-right">Rooms given 2+ times</th>
                  <th className="py-1 font-medium text-right">Income</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {r.days.map((d) => (
                  <tr key={d.day}>
                    <td className="py-1.5">
                      <button onClick={() => setDay(d.day)} className="text-left text-[#1558B0] hover:underline">{dayText(d.day)}</button>
                    </td>
                    <td className="py-1.5 text-right">{d.stays}</td>
                    <td className="py-1.5 text-right">{d.rooms}</td>
                    <td className="py-1.5 text-right">{d.multi || "—"}</td>
                    <td className="py-1.5 text-right font-medium">{inr(d.income)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </>
      )}
    </section>
  );
}
