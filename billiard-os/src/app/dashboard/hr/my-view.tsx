"use client";

import { useState } from "react";
import { api, monthLabel, printSalarySlip, rupees, STATUS_INFO, timeText } from "./shared";
import { CircleCheck, Hand, Printer } from "lucide-react";

interface MyData {
  today: string;
  month: string;
  me: { name: string; designation: string } | null;
  todayAttendance: { status: string; checkIn: string | null; checkOut: string | null } | null;
  todayShift: { name: string; startTime: string; endTime: string } | null;
  attendance: { date: string; status: string; checkIn: string | null; checkOut: string | null }[];
  salary: { payableDays: number; earned: number; net: number; advance: number; bonus: number; deduction: number; counts: Record<string, number> };
  payments: { id: string; month: string; net: number; method: string; paidAt: string }[];
}

// Staff — apni hazri, check-in/out, salary slips
export function MyView({ data, reload }: { data: MyData; reload: () => void }) {
  const [busy, setBusy] = useState(false);

  if (!data.me) {
    return <div className="bg-white rounded-xl border p-10 text-center text-gray-500">Your staff profile was not found. Please ask the owner.</div>;
  }

  const act = async (action: "checkin" | "checkout") => {
    setBusy(true);
    const d = await api("/billiard/api/hr/attendance", "POST", { action });
    setBusy(false);
    if (d.success) reload();
  };

  const t = data.todayAttendance;

  return (
    <div className="max-w-2xl space-y-5">
      <div className="bg-white rounded-xl border p-5">
        <p className="text-sm text-gray-500">Today</p>
        <p className="text-lg font-bold text-gray-900">{data.me.name} · {data.me.designation}</p>
        {data.todayShift && (
          <p className="text-sm text-[#1558B0]">Shift: {data.todayShift.name} ({data.todayShift.startTime}–{data.todayShift.endTime})</p>
        )}
        <p className="text-sm text-gray-600 mt-1">
          {t ? `${STATUS_INFO[t.status]?.label}${t.checkIn ? ` · In ${timeText(t.checkIn)}` : ""}${t.checkOut ? ` · Out ${timeText(t.checkOut)}` : ""}` : "Not checked in yet"}
        </p>
        <div className="flex gap-2 mt-4">
          <button onClick={() => act("checkin")} disabled={busy || !!t?.checkIn} className="flex-1 py-3 bg-emerald-600 hover:bg-emerald-700 disabled:bg-gray-300 text-white font-bold rounded-xl">
            <CircleCheck className="w-4 h-4" aria-hidden="true" /> Check in
          </button>
          <button onClick={() => act("checkout")} disabled={busy || !t?.checkIn || !!t?.checkOut} className="flex-1 py-3 bg-[#1E6FD9] hover:bg-[#1558B0] disabled:bg-gray-300 text-white font-bold rounded-xl">
            <Hand className="w-4 h-4" aria-hidden="true" /> Check out
          </button>
        </div>
      </div>

      <div className="bg-white rounded-xl border p-5">
        <p className="font-semibold text-gray-900 mb-2">{monthLabel(data.month)}</p>
        <div className="flex flex-wrap gap-1.5 mb-3">
          {Object.entries(data.salary.counts).filter(([, n]) => n > 0).map(([s, n]) => (
            <span key={s} className={`text-xs px-2 py-0.5 rounded ${STATUS_INFO[s].color}`}>{STATUS_INFO[s].label} {n}</span>
          ))}
        </div>
        <p className="text-sm text-gray-600">
          {data.salary.payableDays} paid days so far · estimated salary <b>{rupees(data.salary.net)}</b>
          {data.salary.advance > 0 && ` (after ${rupees(data.salary.advance)} advance)`}
        </p>
        <div className="grid grid-cols-7 gap-1 mt-3">
          {data.attendance.map((a) => (
            <div key={a.date} title={`${a.date}: ${STATUS_INFO[a.status]?.label}`} className={`text-center text-[11px] rounded py-1 ${STATUS_INFO[a.status]?.color}`}>
              {Number(a.date.slice(8))}
            </div>
          ))}
        </div>
      </div>

      <div className="bg-white rounded-xl border p-5">
        <p className="font-semibold text-gray-900 mb-2">Salary slips</p>
        {data.payments.length === 0 ? (
          <p className="text-sm text-gray-500">No salary paid yet.</p>
        ) : (
          <div className="divide-y">
            {data.payments.map((p) => (
              <div key={p.id} className="py-2 flex flex-wrap items-center justify-between text-sm gap-2">
                <span>{monthLabel(p.month)} · <b>{rupees(p.net)}</b> ({p.method})</span>
                <button onClick={() => printSalarySlip(p.id)} className="text-[#1E6FD9]"><Printer className="w-4 h-4" aria-hidden="true" /> Slip</button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
