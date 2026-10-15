"use client";

import { confirmDialog } from "@/components/dialogs";
import { useCallback, useEffect, useState } from "react";
import { api, input } from "./shared";
import type { HrStaff } from "./staff-tab";
import { X } from "lucide-react";

interface Shift { id: string; name: string; startTime: string; endTime: string }

function addDays(date: string, n: number) {
  return new Date(new Date(`${date}T00:00:00Z`).getTime() + n * 86400000).toISOString().slice(0, 10);
}

// Shifts + 7 din ka roster (kaun kis din kis shift mein)
export function ShiftsTab({ staff, shifts, today, reload }: { staff: HrStaff[]; shifts: Shift[]; today: string; reload: () => void }) {
  const [from, setFrom] = useState(today);
  const [dates, setDates] = useState<string[]>([]);
  const [assign, setAssign] = useState<Record<string, string>>({});
  const [form, setForm] = useState({ name: "", startTime: "09:00", endTime: "17:00" });
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const d = await api(`/billiard/api/hr/shifts?from=${from}`);
    if (d.success) {
      setDates(d.data.dates);
      const map: Record<string, string> = {};
      for (const a of d.data.assignments) map[`${a.staffId}|${a.date}`] = a.shiftId;
      setAssign(map);
    }
  }, [from]);

  useEffect(() => {
    load();
  }, [load]);

  const addShift = async () => {
    setBusy(true);
    const d = await api("/billiard/api/hr/shifts", "POST", { action: "create", ...form });
    setBusy(false);
    if (d.success) {
      setForm({ name: "", startTime: "09:00", endTime: "17:00" });
      reload();
    }
  };

  const removeShift = async (s: Shift) => {
    if (!(await confirmDialog(`Delete the "${s.name}" shift? It will be removed from the roster.`))) return;
    const d = await api("/billiard/api/hr/shifts", "POST", { action: "delete", shiftId: s.id });
    if (d.success) {
      reload();
      load();
    }
  };

  const setCell = async (staffId: string, date: string, shiftId: string) => {
    setAssign((a) => ({ ...a, [`${staffId}|${date}`]: shiftId }));
    await api("/billiard/api/hr/shifts", "POST", { action: "assign", staffId, date, shiftId: shiftId || null });
  };

  const active = staff.filter((s) => s.isActive);

  return (
    <div>
      <div className="bg-white rounded-xl border p-4 mb-5">
        <p className="font-semibold text-gray-900 mb-2">Shifts</p>
        <div className="flex flex-wrap gap-2 mb-3">
          {shifts.length === 0 && <p className="text-sm text-gray-500">No shifts yet.</p>}
          {shifts.map((s) => (
            <span key={s.id} className="inline-flex items-center gap-2 bg-[#E8F3FE] text-[#1558B0] rounded-lg px-3 py-1.5 text-sm">
              <b>{s.name}</b> {s.startTime}–{s.endTime}
              <button onClick={() => removeShift(s)} className="text-red-500"><X className="w-4 h-4" aria-hidden="true" /> </button>
            </span>
          ))}
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Shift name (Morning)" className={`${input} w-44`} />
          <input type="time" value={form.startTime} onChange={(e) => setForm({ ...form, startTime: e.target.value })} className={`${input} w-32`} />
          <input type="time" value={form.endTime} onChange={(e) => setForm({ ...form, endTime: e.target.value })} className={`${input} w-32`} />
          <button onClick={addShift} disabled={busy} className="px-4 py-2 bg-[#1E6FD9] disabled:bg-[#9CC4F0] text-white rounded-lg text-sm font-medium">+ Add shift</button>
        </div>
      </div>

      {shifts.length > 0 && (
        <>
          <div className="flex flex-wrap items-center gap-2 mb-3">
            <button onClick={() => setFrom(addDays(from, -7))} className="px-3 py-1.5 bg-white border rounded-lg text-sm">← Prev week</button>
            <button onClick={() => setFrom(today)} className="px-3 py-1.5 bg-white border rounded-lg text-sm">This week</button>
            <button onClick={() => setFrom(addDays(from, 7))} className="px-3 py-1.5 bg-white border rounded-lg text-sm">Next week →</button>
          </div>
          <div className="bg-white rounded-xl border overflow-x-auto">
            <table className="w-full min-w-[820px] text-sm">
              <thead className="bg-gray-50 border-b">
                <tr>
                  <th className="sticky left-0 z-10 bg-gray-50 text-left px-3 py-2 text-xs font-semibold text-gray-500 uppercase">Staff</th>
                  {dates.map((d) => (
                    <th key={d} className={`px-2 py-2 text-xs font-semibold uppercase ${d === today ? "text-[#1E6FD9]" : "text-gray-500"}`}>
                      {new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", timeZone: "UTC" })}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y">
                {active.map((s) => (
                  <tr key={s.id}>
                    <td className="sticky left-0 z-10 bg-white px-3 py-2 font-medium text-gray-900 whitespace-nowrap shadow-[2px_0_4px_-2px_rgba(0,0,0,0.1)]">{s.name}</td>
                    {dates.map((d) => (
                      <td key={d} className="px-1 py-1.5">
                        <select
                          value={assign[`${s.id}|${d}`] || ""}
                          onChange={(e) => setCell(s.id, d, e.target.value)}
                          className={`w-full px-1 py-1 rounded-md border text-xs ${assign[`${s.id}|${d}`] ? "bg-[#E8F3FE] border-[#9CC4F0]" : "bg-white"}`}
                        >
                          <option value="">—</option>
                          {shifts.map((sh) => (
                            <option key={sh.id} value={sh.id}>{sh.name}</option>
                          ))}
                        </select>
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
