"use client";

import { useEffect, useState } from "react";
import { Printer } from "lucide-react";
import { GAME_PAY_LABEL, durationLabel, type GameView } from "@/lib/game-calc";
import { inr } from "./ui";

interface TableDay {
  table: string;
  games: number;
  frames: number;
  cancelled: number;
  minutes: number;
  // null = staff ko sale nahi dikhta
  billed: number | null;
  paid: number | null;
  credit: number | null;
}
interface HistoryData {
  date: string;
  showSales: boolean;
  tables: TableDay[];
  summary: { total: number; discount: number; tax: number; payments: number; games: number; byMethod: Record<string, number>; credit: number } | null;
  games: (GameView & { tableLabel: string })[];
}

const istToday = () => new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10);
const timeOf = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" }) : "—");

// Din ka hisaab — kitne game, kitna paisa (cash / UPI / card), har game ki detail
export function HistoryTab() {
  const [date, setDate] = useState(istToday);
  const [data, setData] = useState<HistoryData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let off = false;
    setLoading(true);
    fetch(`/billiard/api/games/history?date=${date}`)
      .then((r) => r.json())
      .then((j) => !off && j.success && setData(j.data))
      .catch(() => {})
      .finally(() => !off && setLoading(false));
    return () => {
      off = true;
    };
  }, [date]);

  return (
    <div>
      <div className="flex items-center gap-3 mb-4">
        <label className="text-sm text-gray-600" htmlFor="game-date">Date</label>
        <input id="game-date" type="date" value={date} max={istToday()} onChange={(e) => e.target.value && setDate(e.target.value)} className="h-10 px-3 border border-gray-300 rounded-lg text-sm" />
      </div>

      {loading && !data ? (
        <p className="text-sm text-gray-500">Loading…</p>
      ) : data ? (
        <>
          {data.summary && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
              <Stat label="Collected" value={inr(data.summary.total)} strong />
              <Stat label="Games" value={String(data.summary.games)} />
              {Object.entries(data.summary.byMethod).map(([m, v]) => (
                <Stat key={m} label={GAME_PAY_LABEL[m] ?? m} value={inr(v)} />
              ))}
              {data.summary.credit > 0 && <Stat label="Still on credit" value={inr(data.summary.credit)} />}
              {data.summary.discount > 0 && <Stat label="Discount given" value={inr(data.summary.discount)} />}
              {data.summary.tax > 0 && <Stat label="GST" value={inr(data.summary.tax)} />}
            </div>
          )}

          {/* Har table ka din — kitne frame / game lage, kitne cancel, paisa kitna (staff ke kaam ka hisaab) */}
          {data.tables.length > 0 && (
            <div className="bg-white border rounded-2xl mb-5 overflow-x-auto">
              <table className="w-full text-sm">
                <caption className="text-left font-bold text-gray-900 px-4 pt-3 pb-2">Each table on this day</caption>
                <thead>
                  <tr className="text-xs text-gray-500 border-b">
                    <th scope="col" className="text-left font-medium px-4 py-2">Table</th>
                    <th scope="col" className="text-right font-medium px-2 py-2">Games</th>
                    <th scope="col" className="text-right font-medium px-2 py-2">Time</th>
                    <th scope="col" className="text-right font-medium px-2 py-2">Cancelled</th>
                    {data.showSales && (
                      <>
                        <th scope="col" className="text-right font-medium px-2 py-2">Bill</th>
                        <th scope="col" className="text-right font-medium px-2 py-2">Received</th>
                        <th scope="col" className="text-right font-medium px-4 py-2">Credit</th>
                      </>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {data.tables.map((t) => (
                    <tr key={t.table}>
                      <th scope="row" className="text-left font-semibold text-gray-900 px-4 py-2">{t.table}</th>
                      <td className="text-right px-2 py-2 tabular-nums">
                        {t.games}
                        {t.frames > 0 && t.frames === t.games ? " frames" : t.frames > 0 ? ` (${t.frames} frames)` : ""}
                      </td>
                      <td className="text-right px-2 py-2 tabular-nums">{durationLabel(t.minutes)}</td>
                      <td className={`text-right px-2 py-2 tabular-nums ${t.cancelled > 0 ? "text-red-600 font-semibold" : "text-gray-400"}`}>{t.cancelled}</td>
                      {data.showSales && (
                        <>
                          <td className="text-right px-2 py-2 tabular-nums">{inr(t.billed ?? 0)}</td>
                          <td className="text-right px-2 py-2 tabular-nums text-emerald-700">{inr(t.paid ?? 0)}</td>
                          <td className={`text-right px-4 py-2 tabular-nums ${(t.credit ?? 0) > 0 ? "text-amber-700 font-semibold" : "text-gray-400"}`}>{inr(t.credit ?? 0)}</td>
                        </>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {data.games.length === 0 ? (
            <p className="text-sm text-gray-500 bg-white border rounded-xl p-6 text-center">No games finished on this day.</p>
          ) : (
            <div className="bg-white border rounded-2xl divide-y">
              {data.games.map((g) => {
                const paid = g.payments.filter((p) => p.status === "PAID").reduce((a, p) => a + p.amount, 0);
                const mins = g.players.reduce((a, p) => Math.max(a, p.minutes), 0);
                return (
                  <div key={g.id} className="p-4 flex items-center gap-3">
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-gray-900">
                        {g.tableLabel} · #{g.number}
                        {g.status === "CANCELLED" && <span className="ml-2 text-xs font-semibold text-red-600">Cancelled</span>}
                        {g.status === "BILLING" && <span className="ml-2 text-xs font-semibold text-amber-700">Owner OK pending</span>}
                        {g.payments.some((p) => p.status === "UNPAID") && <span className="ml-2 text-xs font-semibold text-red-600">{g.payments.some((p) => p.method === "CREDIT" && p.status === "UNPAID") ? "Credit" : "Unpaid"}</span>}
                      </p>
                      <p className="text-xs text-gray-500">
                        {timeOf(g.startedAt)} – {timeOf(g.endedAt)} · {g.players.length} player{g.players.length === 1 ? "" : "s"} · {durationLabel(mins)}
                        {g.payments.length > 0 && ` · ${[...new Set(g.payments.map((p) => GAME_PAY_LABEL[p.method] ?? p.method))].join(" + ")}`}
                        {g.payments.some((p) => p.payerName) && ` · paid by ${g.payments.filter((p) => p.payerName).map((p) => p.payerName).join(" & ")}`}
                      </p>
                    </div>
                    {data.showSales && <span className="font-bold">{inr(paid)}</span>}
                    {g.status === "CLOSED" && (
                      <a href={`/billiard/print/game/${g.id}`} target="_blank" rel="noopener noreferrer" aria-label="Print bill" className="w-9 h-9 rounded-lg border flex items-center justify-center text-gray-500 hover:bg-gray-50">
                        <Printer className="w-4 h-4" aria-hidden="true" />
                      </a>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </>
      ) : (
        <p className="text-sm text-red-600">Could not load history.</p>
      )}
    </div>
  );
}

function Stat({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={`rounded-xl border p-3 ${strong ? "bg-emerald-50 border-emerald-200" : "bg-white"}`}>
      <p className="text-xs text-gray-500">{label}</p>
      <p className={`font-bold ${strong ? "text-xl text-emerald-800" : "text-lg text-gray-900"}`}>{value}</p>
    </div>
  );
}
