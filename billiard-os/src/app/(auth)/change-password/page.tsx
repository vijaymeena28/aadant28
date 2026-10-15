"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CircleCheck } from "lucide-react";

// Logged-in user (owner, staff, admin) — apna password badle
export default function ChangePasswordPage() {
  const router = useRouter();
  const [form, setForm] = useState({ currentPassword: "", newPassword: "", confirm: "" });
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.newPassword !== form.confirm) return setError("New passwords do not match");
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/billiard/api/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword: form.currentPassword, newPassword: form.newPassword }),
      });
      const data = await res.json();
      if (data.success) setDone(true);
      else setError(data.error || "Something went wrong");
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const field = "w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1E6FD9] text-sm";

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-8">
      <h1 className="text-2xl font-bold text-gray-900 mb-4">Change password</h1>
      {done ? (
        <>
          <p className="text-sm text-gray-600 mb-6"><CircleCheck className="w-4 h-4" aria-hidden="true" /> Your password has been changed.</p>
          <button onClick={() => router.back()} className="w-full py-2.5 bg-[#1E6FD9] hover:bg-[#1558B0] text-white font-semibold rounded-lg text-sm">
            Go back
          </button>
        </>
      ) : (
        <>
          {error && <div className="mb-4 p-3 bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg">{error}</div>}
          <form onSubmit={submit} className="space-y-4">
            <input type="password" value={form.currentPassword} onChange={(e) => setForm({ ...form, currentPassword: e.target.value })} required placeholder="Current password" autoComplete="current-password" className={field} />
            <input type="password" value={form.newPassword} onChange={(e) => setForm({ ...form, newPassword: e.target.value })} required minLength={8} placeholder="New password (min 8 characters)" autoComplete="new-password" className={field} />
            <input type="password" value={form.confirm} onChange={(e) => setForm({ ...form, confirm: e.target.value })} required placeholder="Confirm new password" autoComplete="new-password" className={field} />
            <button type="submit" disabled={loading} className="w-full py-2.5 bg-[#1E6FD9] hover:bg-[#1558B0] disabled:bg-[#9CC4F0] text-white font-semibold rounded-lg text-sm">
              {loading ? "Saving..." : "Change password"}
            </button>
          </form>
          <button onClick={() => router.back()} className="w-full mt-3 text-sm text-gray-500">Cancel</button>
        </>
      )}
    </div>
  );
}
