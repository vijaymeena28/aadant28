"use client";

import { useCallback, useEffect, useState } from "react";
import { api, STATUS_INFO, STATUS_ORDER, timeText } from "./shared";
import { CircleCheck } from "lucide-react";

interface Row {
  staffId: string;
  name: string;
  designation: string;
  hasLogin: boolean;
  shift: string | null;
  status: string | null;
  checkIn: string | null;
  checkOut: string | null;
}

// Manager — ek din ki sabki hazri
export function AttendanceTab({ today }: { today: string }) {
  const [date, setDate] = useState(today);
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const d = await api(`/billiard/api/hr/attendance?date=${date}`);
    if (d.success) setRows(d.data);
    setLoading(false);
  }, [date]);

  useEffect(() => {
    load();
  }, [load]);

  const mark = async (entries: { staffId: string; status: string | null }[]) => {
    setBusy(true);
    const d = await api("/billiard/api/hr/attendance", "POST", { action: "mark", date, entries });
    setBusy(false);
    if (d.success) load();
  };

  const counts = STATUS_ORDER.map((s) => ({ s, n: rows.filter((r) => r.status === s).length }));
  const unmarked = rows.filter((r) => !r.status);

  return (
    <div>
      <div className="flex flex-wrap items-center gap-3 mb-4">
        <input type="date" value={date} max={today} onChange={(e) => e.target.value && setDate(e.target.value)} className="px-3 py-2 border rounded-lg text-sm" />
        {unmarked.length > 0 && (
          <button
            onClick={() => mark(unmarked.map((r) => ({ staffId: r.staffId, status: "PRESENT" })))}
            disabled={busy}
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold rounded-lg"
          >
            <CircleCheck className="w-4 h-4" aria-hidden="true" /> Mark remaining {unmarked.length} present
          </button>
        )}
        <div className="flex flex-wrap gap-2 text-xs">
          {counts.map(({ s, n }) => (
            <span key={s} className="px-2 py-1 rounded-full bg-white border">
              {STATUS_INFO[s].label}: <b>{n}</b>
            </span>
          ))}
          {unmarked.length > 0 && <span className="px-2 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-700">Not marked: <b>{unmarked.length}</b></span>}
        </div>
      </div>

      {loading ? (
        <p className="text-gray-500 py-10 text-center">Loading...</p>
      ) : rows.length === 0 ? (
        <div className="bg-white rounded-xl border p-10 text-center text-gray-500">Add staff in the Staff tab first.</div>
      ) : (
        <div className="bg-white rounded-xl border divide-y">
          {rows.map((r) => (
            <div key={r.staffId} className="p-3 flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <p className="font-medium text-gray-900">{r.name}</p>
                <p className="text-xs text-gray-500">
                  {r.designation}
                  {r.shift && ` · ${r.shift} shift`}
                  {r.checkIn && ` · In ${timeText(r.checkIn)}`}
                  {r.checkOut && ` · Out ${timeText(r.checkOut)}`}
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {STATUS_ORDER.map((s) => (
                  <button
                    key={s}
                    onClick={() => mark([{ staffId: r.staffId, status: r.status === s ? null : s }])}
                    disabled={busy}
                    title={STATUS_INFO[s].label}
                    className={`min-w-[44px] px-2.5 py-1.5 rounded-lg text-sm font-semibold border transition ${
                      r.status === s ? `${STATUS_INFO[s].color} border-transparent` : "bg-white text-gray-600 hover:bg-gray-50"
                    }`}
                  >
                    {STATUS_INFO[s].short}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
      <p className="text-xs text-gray-500 mt-3">P = Present · ½ = Half day · A = Absent · L = Leave (unpaid) · Off = Week off (paid). Tap again to clear.</p>
    </div>
  );
}
