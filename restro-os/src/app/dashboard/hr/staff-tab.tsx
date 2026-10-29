"use client";

import { confirmDialog } from "@/components/dialogs";
import { useState } from "react";
import { api, input, rupees } from "./shared";
import { CircleCheck, Pencil } from "lucide-react";

export interface HrStaff {
  id: string;
  name: string;
  phone: string | null;
  designation: string;
  // Guest ka tip isi UPI pe
  upiId: string | null;
  joiningDate: string;
  salaryType: "MONTHLY" | "DAILY";
  salaryAmount: number;
  hasLogin: boolean;
  isActive: boolean;
}

const empty = { name: "", phone: "", designation: "", upiId: "", joiningDate: "", salaryType: "MONTHLY", salaryAmount: "" };

// Staff ke HR profile — login wale apne aap aate hain, helper/cleaner yahan jodo
export function StaffTab({ staff, reload }: { staff: HrStaff[]; reload: () => void }) {
  const [form, setForm] = useState(empty);
  const [editId, setEditId] = useState<string | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [busy, setBusy] = useState(false);

  const startEdit = (s: HrStaff) => {
    setEditId(s.id);
    setShowAdd(true);
    setForm({
      name: s.name,
      phone: s.phone || "",
      designation: s.designation,
      upiId: s.upiId || "",
      joiningDate: s.joiningDate.slice(0, 10),
      salaryType: s.salaryType,
      salaryAmount: String(s.salaryAmount),
    });
  };

  const save = async () => {
    setBusy(true);
    const body = {
      name: form.name,
      phone: form.phone || undefined,
      designation: form.designation,
      upiId: form.upiId.trim(),
      joiningDate: form.joiningDate || undefined,
      salaryType: form.salaryType,
      salaryAmount: parseFloat(form.salaryAmount) || 0,
    };
    const d = editId ? await api("/api/hr", "PATCH", { id: editId, ...body }) : await api("/api/hr", "POST", body);
    setBusy(false);
    if (d.success) {
      setForm(empty);
      setEditId(null);
      setShowAdd(false);
      reload();
    }
  };

  const toggleActive = async (s: HrStaff) => {
    if (s.isActive && !(await confirmDialog(`Mark ${s.name} as left? Their history and salary records are kept.`))) return;
    const d = await api("/api/hr", "PATCH", { id: s.id, isActive: !s.isActive });
    if (d.success) reload();
  };

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <p className="text-sm text-gray-500">
          Staff with a login appear here automatically (add them in the Staff page). Add helpers and cleaners without a login here.
        </p>
        <button
          onClick={() => {
            setShowAdd(!showAdd);
            setEditId(null);
            setForm(empty);
          }}
          className="px-4 py-2 bg-[#1E6FD9] hover:bg-[#1558B0] text-white font-medium rounded-lg text-sm"
        >
          + Add staff (no login)
        </button>
      </div>
      <div className="text-xs text-gray-500 -mt-2 mb-4">
        Tips: add a waiter&apos;s UPI ID (Edit) and guests can tip them from the bill link. Tips go straight to the waiter.
      </div>

      {showAdd && (
        <div className="bg-[#F6FAFF] border rounded-xl p-4 mb-4">
          <p className="font-semibold text-gray-900 mb-3">{editId ? "Edit staff" : "Add staff"}</p>
          <div className="grid sm:grid-cols-3 gap-3">
            <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Full name" className={input} />
            <input value={form.designation} onChange={(e) => setForm({ ...form, designation: e.target.value })} placeholder="Job (Chef, Helper, Cleaner)" className={input} />
            <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="Phone" className={input} />
            <div className="sm:col-span-3">
              <label className="block text-xs text-gray-500 mb-1">UPI ID (optional) — for paying salary, and guests can tip them from the bill link</label>
              <input value={form.upiId} onChange={(e) => setForm({ ...form, upiId: e.target.value })} placeholder="name@okaxis" className={input} />
            </div>
            <div>
              <label className="block text-xs text-gray-500 mb-1">Joining date</label>
              <input type="date" value={form.joiningDate} onChange={(e) => setForm({ ...form, joiningDate: e.target.value })} className={input} />
            </div>
            <div>
              <label className="block text-xs text-gray-500 mb-1">Salary type</label>
              <select value={form.salaryType} onChange={(e) => setForm({ ...form, salaryType: e.target.value })} className={input}>
                <option value="MONTHLY">Monthly salary</option>
                <option value="DAILY">Daily wage</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-gray-500 mb-1">{form.salaryType === "DAILY" ? "Per day (₹)" : "Per month (₹)"}</label>
              <input type="number" min={0} value={form.salaryAmount} onChange={(e) => setForm({ ...form, salaryAmount: e.target.value })} className={input} />
            </div>
          </div>
          <div className="flex gap-2 mt-3">
            <button onClick={save} disabled={busy} className="px-5 py-2 bg-[#1E6FD9] disabled:bg-[#9CC4F0] text-white font-medium rounded-lg text-sm">
              {busy ? "Saving..." : "Save"}
            </button>
            <button onClick={() => { setShowAdd(false); setEditId(null); }} className="px-4 py-2 text-sm text-gray-500">Cancel</button>
          </div>
        </div>
      )}

      {/* Phone pe cards — table side-scroll nahi */}
      <div className="md:hidden space-y-3">
        {staff.length === 0 && <p className="bg-white rounded-xl border px-4 py-10 text-center text-gray-500">No staff yet.</p>}
        {staff.map((s) => (
          <div key={s.id} className={`bg-white rounded-xl border p-4 ${s.isActive ? "" : "opacity-50"}`}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-medium text-gray-900">{s.name} {s.hasLogin && <span className="text-xs text-gray-500">· <CircleCheck className="w-4 h-4" aria-hidden="true" /> login</span>}</p>
                <p className="text-sm text-gray-600">{s.designation}{s.phone ? ` · ${s.phone}` : ""}</p>
                {s.upiId && <p className="text-xs text-gray-500">UPI {s.upiId}</p>}
                <p className="text-xs text-gray-500 mt-0.5">
                  Joined {new Date(s.joiningDate).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })} ·{" "}
                  {s.salaryAmount > 0 ? `${rupees(s.salaryAmount)} / ${s.salaryType === "DAILY" ? "day" : "month"}` : <span className="text-amber-600">Salary not set</span>}
                </p>
              </div>
            </div>
            <div className="flex gap-2 mt-3 text-sm">
              <button onClick={() => startEdit(s)} className="px-3 h-10 rounded-lg bg-[#E8F3FE] text-[#1558B0] font-medium"><Pencil className="w-4 h-4" aria-hidden="true" /> Edit</button>
              <button onClick={() => toggleActive(s)} className={`px-3 h-10 rounded-lg font-medium ${s.isActive ? "bg-red-50 text-red-600" : "bg-emerald-50 text-emerald-700"}`}>
                {s.isActive ? "Mark left" : "Rejoin"}
              </button>
            </div>
          </div>
        ))}
      </div>

      <div className="hidden md:block bg-white rounded-xl border overflow-x-auto">
        <table className="w-full min-w-[680px]">
          <thead className="bg-gray-50 border-b">
            <tr>
              {["Name", "Job", "Joined", "Salary", "Login", ""].map((h) => (
                <th key={h} className="text-left px-4 py-2.5 text-xs font-semibold text-gray-500 uppercase">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y">
            {staff.map((s) => (
              <tr key={s.id} className={s.isActive ? "" : "opacity-50"}>
                <td className="px-4 py-2.5">
                  <p className="font-medium text-gray-900">{s.name}</p>
                  {s.phone && <p className="text-xs text-gray-500">{s.phone}</p>}
                  {s.upiId && <p className="text-xs text-gray-500">UPI {s.upiId}</p>}
                </td>
                <td className="px-4 py-2.5 text-sm">{s.designation}</td>
                <td className="px-4 py-2.5 text-sm text-gray-600">{new Date(s.joiningDate).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })}</td>
                <td className="px-4 py-2.5 text-sm">
                  {s.salaryAmount > 0 ? `${rupees(s.salaryAmount)} / ${s.salaryType === "DAILY" ? "day" : "month"}` : <span className="text-amber-600">Not set</span>}
                </td>
                <td className="px-4 py-2.5 text-sm">{s.hasLogin ? <CircleCheck className="w-4 h-4 text-emerald-600" aria-label="Has login" /> : "—"}</td>
                <td className="px-4 py-2.5 text-right whitespace-nowrap text-sm">
                  <button onClick={() => startEdit(s)} className="text-[#1E6FD9] mr-3"><Pencil className="w-4 h-4" aria-hidden="true" /> Edit</button>
                  <button onClick={() => toggleActive(s)} className={s.isActive ? "text-red-500" : "text-emerald-600"}>
                    {s.isActive ? "Mark left" : "Rejoin"}
                  </button>
                </td>
              </tr>
            ))}
            {staff.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center text-gray-500">No staff yet.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
