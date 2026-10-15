"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "./shared";
import { AttendanceTab } from "./attendance-tab";
import { StaffTab, type HrStaff } from "./staff-tab";
import { ShiftsTab } from "./shifts-tab";
import { SalaryTab } from "./salary-tab";
import { MyView } from "./my-view";
import { AlarmClock, Banknote, CalendarCheck, Users } from "lucide-react";

export default function HrPage() {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [data, setData] = useState<any>(null);
  const [tab, setTab] = useState("attendance");

  const load = useCallback(async () => {
    const d = await api("/billiard/api/hr");
    if (d.success) setData(d.data);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (!data) return <p className="text-gray-500 py-20 text-center">Loading...</p>;

  if (!data.canManage) {
    return (
      <div>
        <h1 className="text-2xl font-bold text-gray-900 mb-1">My Attendance</h1>
        <p className="text-gray-500 mb-6">Check in when you arrive and check out when you leave.</p>
        <MyView data={data} reload={load} />
      </div>
    );
  }

  const staff: HrStaff[] = data.staff;
  const tabs = [
    { key: "attendance", label: "Attendance", icon: CalendarCheck },
    { key: "staff", label: `Staff (${staff.filter((s) => s.isActive).length})`, icon: Users },
    { key: "shifts", label: "Shifts", icon: AlarmClock },
    { key: "salary", label: "Salary", icon: Banknote },
  ];

  return (
    <div className="max-w-6xl">
      <h1 className="text-2xl font-bold text-gray-900 mb-1">Attendance &amp; Salary</h1>
      <p className="text-gray-500 mb-5">Daily attendance, shifts and monthly salary for all your staff</p>

      <div className="flex gap-2 mb-5 overflow-x-auto" style={{ scrollbarWidth: "none" }}>
        {tabs.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`whitespace-nowrap px-4 py-2 rounded-lg text-sm font-medium ${tab === t.key ? "bg-[#1E6FD9] text-white" : "bg-white border text-gray-600"}`}
          >
            <t.icon className="w-4 h-4" aria-hidden="true" /> {t.label}
          </button>
        ))}
      </div>

      {tab === "attendance" && <AttendanceTab today={data.today} />}
      {tab === "staff" && <StaffTab staff={staff} reload={load} />}
      {tab === "shifts" && <ShiftsTab staff={staff} shifts={data.shifts} today={data.today} reload={load} />}
      {tab === "salary" && <SalaryTab currentMonth={data.month} />}
    </div>
  );
}
