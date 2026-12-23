"use client";

import { toast } from "sonner";
import { confirmDialog, promptDialog } from "@/components/dialogs";
import { useState, useEffect, useCallback } from "react";
import { PageSkeleton } from "../page-skeleton";
import { peekCache, putCache } from "@/lib/page-cache";
import { KeyRound, Trash2 } from "lucide-react";

interface StaffMember {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: string;
  isActive: boolean;
  isMe: boolean;
  outletId?: string | null;
  // Billiard: QR se aaya game payment le sakta hai (owner ne tick diya)
  gamePay?: boolean;
}

const ROLE_INFO: Record<string, { label: string; desc: string; color: string }> = {
  OWNER: { label: "Owner", desc: "Full access", color: "bg-gray-900 text-white" },
  MANAGER: { label: "Manager", desc: "Menu, tables, billing, staff, settings", color: "bg-indigo-100 text-indigo-700" },
  CASHIER: { label: "Cashier", desc: "Orders, billing, customers", color: "bg-green-100 text-green-700" },
  KITCHEN: { label: "Kitchen", desc: "KOT and order status", color: "bg-yellow-100 text-yellow-700" },
  WAITER: { label: "Waiter", desc: "Live orders", color: "bg-blue-100 text-blue-700" },
};

const emptyForm = { name: "", email: "", phone: "", password: "", role: "WAITER" };

export default function StaffPage() {
  // Pichhli baar ka data (isi tab mein) — page turant dikhe, naya peeche se aa jaata hai
  const cached = peekCache<{ staff: StaffMember[]; assignableRoles: string[]; outlets?: { id: string; name: string }[]; myRole?: string }>("staff");
  const [staff, setStaff] = useState<StaffMember[]>(cached?.staff ?? []);
  const [assignable, setAssignable] = useState<string[]>(cached?.assignableRoles ?? []);
  const [loading, setLoading] = useState(!cached);
  const [myRole, setMyRole] = useState(cached?.myRole ?? "");
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);

  // Branches — 2+ hon tabhi staff ko branch dene ka option
  const [outlets, setOutlets] = useState<{ id: string; name: string }[]>(cached?.outlets ?? []);
  const branchSelect = (m: StaffMember) =>
    outlets.length > 1 && canManage(m) && m.role !== "OWNER" ? (
      <select value={m.outletId ?? ""} onChange={(e) => update(m.id, { outletId: e.target.value || null })} aria-label={`Branch for ${m.name}`} className="text-sm border rounded-lg px-2 h-10">
        <option value="">All branches</option>
        {outlets.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
      </select>
    ) : null;

  // Game payment ka access — sirf owner de/hata sakta hai; game tables wale roles ko (kitchen nahi)
  const gamePayBox = (m: StaffMember) =>
    myRole === "OWNER" && !m.isMe && ["MANAGER", "CASHIER", "WAITER"].includes(m.role) ? (
      <label className="inline-flex items-center gap-2 text-sm border rounded-lg px-2 h-10 cursor-pointer whitespace-nowrap">
        <input type="checkbox" checked={!!m.gamePay} onChange={(e) => update(m.id, { gamePay: e.target.checked })} className="w-4 h-4" />
        Can take game payments
      </label>
    ) : null;

  const fetchStaff = useCallback(async () => {
    try {
      const res = await fetch("/billiard/api/staff");
      const data = await res.json();
      if (data.success) {
        setStaff(data.data.staff);
        setAssignable(data.data.assignableRoles);
        setMyRole(data.data.myRole ?? "");
        setOutlets(data.data.outlets ?? []);
        putCache("staff", data.data);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchStaff();
  }, [fetchStaff]);

  const handleAdd = async () => {
    setSaving(true);
    try {
      const res = await fetch("/billiard/api/staff", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, phone: form.phone || undefined }),
      });
      const data = await res.json();
      if (data.success) {
        setForm(emptyForm);
        setShowForm(false);
        fetchStaff();
      } else {
        toast.error(data.error);
      }
    } finally {
      setSaving(false);
    }
  };

  const update = async (id: string, body: object) => {
    const res = await fetch("/billiard/api/staff", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ restaurantUserId: id, ...body }),
    });
    const data = await res.json();
    if (data.success) fetchStaff();
    else toast.error(data.error);
  };

  const resetPassword = async (m: StaffMember) => {
    const password = await promptDialog(`New password for ${m.name} (min 8 characters)`);
    if (password) update(m.id, { password });
  };

  const remove = async (m: StaffMember) => {
    if (!(await confirmDialog(`Remove ${m.name} from your staff?`))) return;
    const res = await fetch(`/billiard/api/staff?id=${m.id}`, { method: "DELETE" });
    const data = await res.json();
    if (data.success) fetchStaff();
    else toast.error(data.error);
  };

  const canManage = (m: StaffMember) => !m.isMe && assignable.includes(m.role);

  if (loading) return <PageSkeleton />;

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between mb-6 gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Staff</h1>
          <p className="text-gray-500 text-sm">Each staff member gets their own login with role-based access</p>
        </div>
        <button
          onClick={() => setShowForm(!showForm)}
          className="px-4 py-2 bg-[#1E6FD9] hover:bg-[#1558B0] text-white font-medium rounded-lg text-sm transition whitespace-nowrap"
        >
          + Add Staff
        </button>
      </div>

      {showForm && (
        <div className="bg-white rounded-xl border p-5 mb-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
            <input placeholder="Full name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#1E6FD9]" />
            <input placeholder="Email (used for login)" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#1E6FD9]" />
            <input placeholder="Phone (optional)" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#1E6FD9]" />
            <input placeholder="Password (min 8)" type="text" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })}
              className="px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#1E6FD9]" />
          </div>
          <div className="flex flex-wrap gap-2 mb-4">
            {assignable.map((r) => (
              <button key={r} onClick={() => setForm({ ...form, role: r })}
                className={`px-3 py-2 rounded-lg text-left border text-sm transition ${form.role === r ? "border-[#1E6FD9] bg-[#E8F3FE]" : "hover:bg-gray-50"}`}>
                <p className="font-medium">{ROLE_INFO[r].label}</p>
                <p className="text-xs text-gray-500">{ROLE_INFO[r].desc}</p>
              </button>
            ))}
          </div>
          <button onClick={handleAdd} disabled={saving}
            className="px-5 py-2.5 bg-[#1E6FD9] hover:bg-[#1558B0] disabled:bg-[#9CC4F0] text-white font-medium rounded-lg text-sm transition">
            {saving ? "Saving..." : "Save Staff"}
          </button>
          <p className="text-xs text-gray-500 mt-2">Share this email and password with the staff member — they can sign in at /login.</p>
        </div>
      )}

      {/* Phone pe cards — table side-scroll nahi */}
      <div className="md:hidden space-y-3">
        {staff.map((m) => (
          <div key={m.id} className={`bg-white rounded-xl border p-4 ${m.isActive ? "" : "opacity-50"}`}>
            <div className="flex flex-wrap items-start justify-between gap-2 mb-2">
              <div className="min-w-0">
                <p className="font-medium">{m.name} {m.isMe && <span className="text-xs text-gray-400">(you)</span>}</p>
                <p className="text-sm text-gray-600 truncate">{m.email}</p>
              </div>
              {canManage(m) ? (
                <button onClick={() => update(m.id, { isActive: !m.isActive })}
                  className={`text-xs px-3 py-2 rounded-full font-medium shrink-0 ${m.isActive ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"}`}>
                  {m.isActive ? "Active" : "Blocked"}
                </button>
              ) : (
                <span className="text-xs text-gray-500 shrink-0">{m.isActive ? "Active" : "Blocked"}</span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {canManage(m) ? (
                <>
                <select value={m.role} onChange={(e) => update(m.id, { role: e.target.value })}
                  aria-label={`Role for ${m.name}`}
                  className="text-sm border rounded-lg px-2 h-10">
                  {assignable.map((r) => <option key={r} value={r}>{ROLE_INFO[r].label}</option>)}
                </select>
                {branchSelect(m)}
                {gamePayBox(m)}
                </>
              ) : (
                <span className={`text-xs px-2 py-1 rounded-full font-medium ${ROLE_INFO[m.role]?.color}`}>{ROLE_INFO[m.role]?.label || m.role}</span>
              )}
              {canManage(m) && (
                <>
                  <button onClick={() => resetPassword(m)} className="text-sm px-3 h-10 rounded-lg bg-gray-100"><KeyRound className="w-4 h-4" aria-hidden="true" /> Password</button>
                  <button onClick={() => remove(m)} className="text-sm px-3 h-10 rounded-lg bg-red-50 text-red-600"><Trash2 className="w-4 h-4" aria-hidden="true" /> Remove</button>
                </>
              )}
            </div>
          </div>
        ))}
      </div>

      <div className="hidden md:block bg-white rounded-xl border overflow-x-auto">
        <table className="w-full min-w-[640px]">
          <thead className="bg-gray-50 border-b">
            <tr>
              {["Name", "Email", "Role", "Access", ""].map((h) => (
                <th key={h} className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y">
            {staff.map((m) => (
              <tr key={m.id} className={m.isActive ? "" : "opacity-50"}>
                <td className="px-5 py-3 font-medium">{m.name} {m.isMe && <span className="text-xs text-gray-400">(you)</span>}</td>
                <td className="px-5 py-3 text-sm text-gray-600">{m.email}</td>
                <td className="px-5 py-3">
                  {canManage(m) ? (
                    <div className="flex flex-wrap gap-2">
                    <select value={m.role} onChange={(e) => update(m.id, { role: e.target.value })}
                      className="text-sm border rounded-lg px-2 py-1">
                      {assignable.map((r) => <option key={r} value={r}>{ROLE_INFO[r].label}</option>)}
                    </select>
                    {branchSelect(m)}
                    {gamePayBox(m)}
                    </div>
                  ) : (
                    <span className={`text-xs px-2 py-1 rounded-full font-medium ${ROLE_INFO[m.role]?.color}`}>{ROLE_INFO[m.role]?.label || m.role}</span>
                  )}
                </td>
                <td className="px-5 py-3 text-sm">
                  {canManage(m) ? (
                    <button onClick={() => update(m.id, { isActive: !m.isActive })}
                      className={`text-xs px-2 py-1 rounded-full font-medium ${m.isActive ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"}`}>
                      {m.isActive ? "Active" : "Blocked"}
                    </button>
                  ) : (
                    <span className="text-xs text-gray-500">{m.isActive ? "Active" : "Blocked"}</span>
                  )}
                </td>
                <td className="px-5 py-3 text-right whitespace-nowrap">
                  {canManage(m) && (
                    <>
                      <button onClick={() => resetPassword(m)} className="text-xs text-gray-500 hover:text-gray-800 mr-3"><KeyRound className="w-4 h-4" aria-hidden="true" /> Password</button>
                      <button onClick={() => remove(m)} className="text-xs text-red-500 hover:text-red-700"><Trash2 className="w-4 h-4" aria-hidden="true" /> Remove</button>
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
