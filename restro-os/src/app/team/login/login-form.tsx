"use client";

import { useState } from "react";
import Link from "next/link";
import { clearPageCache } from "@/lib/page-cache";
import { PasswordInput } from "@/components/password-input";

// AADANT28 team ka login — developer, editor, sales partner, admin. Business ka login /login pe hai.
export function TeamLoginForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/team-login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password }) });
      const j = await res.json();
      if (!j.success) {
        setError(j.error || "Login failed");
        setLoading(false);
        return;
      }
      clearPageCache();
      window.location.assign("/team");
    } catch {
      setError("Something went wrong. Please try again.");
      setLoading(false);
    }
  };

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
          <p className="mt-2 text-sm font-semibold tracking-widest text-[#1558B0]">TEAM</p>
        </div>
        <form method="post" onSubmit={submit} className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6 sm:p-8 grid gap-4">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Team Login</h1>
            <p className="mt-1 text-sm text-gray-500">For people who work with AADANT28: developers, editors and sales partners.</p>
          </div>
          <label className="grid gap-1 text-sm font-medium text-gray-700">
            Email
            <input
              type="email"
              required
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full h-11 px-3 border border-gray-300 rounded-lg text-[15px] focus:outline-none focus:ring-2 focus:ring-[#1E6FD9]"
            />
          </label>
          <label className="grid gap-1 text-sm font-medium text-gray-700">
            Password
            <PasswordInput value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
          </label>
          {error && (
            <p className="text-sm text-red-600" role="alert">
              {error}
            </p>
          )}
          <button type="submit" disabled={loading} className="h-11 rounded-lg bg-[#1E6FD9] hover:bg-[#1558B0] disabled:opacity-60 text-white font-semibold">
            {loading ? "Logging in…" : "Log in"}
          </button>
          <p className="text-xs text-gray-500 text-center">
            Forgot your password? Ask the AADANT28 team for a new one.
            <br />
            Own a business? <Link href="/login" className="font-semibold text-[#1558B0] underline">Log in here</Link>
          </p>
        </form>
      </div>
    </div>
  );
}
