"use client";

import { useState } from "react";
import Link from "next/link";
import { clearPageCache } from "@/lib/page-cache";

// Sales team ka login — business chunne ka sawaal nahi; login hote hi Sales page
export default function SalesLoginPage() {
  const [form, setForm] = useState({ email: "", password: "" });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form) });
      const data = await res.json();
      if (!data.success) {
        setError(data.error || "Login failed");
        setLoading(false);
        return;
      }
      clearPageCache();
      // Sales team ka nahi — apne business / admin pe
      const dest = data.data.hasSales ? "/sales" : data.data.isAdmin && !data.data.hasRestaurant ? "/admin" : "/dashboard";
      window.location.assign(dest);
    } catch {
      setError("Something went wrong. Please try again.");
      setLoading(false);
    }
  };

  const input = "w-full h-11 px-3 border border-gray-300 rounded-lg text-[15px] focus:outline-none focus:ring-2 focus:ring-[#1E6FD9]";
  return (
    <div className="min-h-screen bg-gradient-to-br from-[#E8F3FE] via-white to-[#F6FAFF] flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-6">
          <Link href="/" className="inline-flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo-icon.png" alt="AADANT28 logo" className="h-16 w-16" />
            <span className="font-extrabold text-3xl tracking-tight text-[#0B2545]">
              AADANT<span className="text-[#1E6FD9]">28</span>
            </span>
          </Link>
          <p className="mt-2 text-sm font-semibold tracking-widest text-[#1558B0]">SALES TEAM</p>
        </div>
        <form onSubmit={submit} className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6 sm:p-8 grid gap-4">
          <h1 className="text-2xl font-bold text-gray-900">Log in</h1>
          <label className="grid gap-1 text-sm font-medium text-gray-700">
            Email
            <input type="email" required autoComplete="username" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className={input} />
          </label>
          <label className="grid gap-1 text-sm font-medium text-gray-700">
            Password
            <input type="password" required autoComplete="current-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className={input} />
          </label>
          {error && (
            <p className="text-sm text-red-600" role="alert">
              {error}
            </p>
          )}
          <button type="submit" disabled={loading} className="h-11 rounded-lg bg-[#1E6FD9] hover:bg-[#1558B0] disabled:opacity-60 text-white font-semibold">
            {loading ? "Logging in…" : "Log in"}
          </button>
          <p className="text-xs text-gray-500 text-center">Forgot your password? Ask the AADANT28 team for a new one.</p>
        </form>
      </div>
    </div>
  );
}
