"use client";

import { useEffect, useState } from "react";
import { ShieldCheck } from "lucide-react";
import { LogoutButton } from "@/app/dashboard/logout-button";

// Admin panel se pehle — admin ke email pe 6 ank ka code (lib/admin-code.ts). Sahi code → 12 ghante ke liye panel khula.
export function AdminCodeGate({ email }: { email: string }) {
  const [token, setToken] = useState("");
  const [sentTo, setSentTo] = useState("");
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [resendIn, setResendIn] = useState(0);

  useEffect(() => {
    if (resendIn <= 0) return;
    const t = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  async function call(body: object) {
    const res = await fetch("/api/admin/verify", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const j = await res.json().catch(() => null);
    if (!res.ok || !j?.success) throw new Error(j?.error || "Something went wrong. Please try again.");
    return j.data as { open?: boolean; token?: string; email?: string };
  }

  async function send() {
    setLoading(true);
    setError("");
    try {
      const d = await call({ action: "send" });
      if (d.open) return window.location.reload();
      setToken(d.token || "");
      setSentTo(d.email || email);
      setCode("");
      setResendIn(60);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  async function verify() {
    setLoading(true);
    setError("");
    try {
      await call({ action: "verify", code, token });
      window.location.reload();
    } catch (e) {
      setError((e as Error).message);
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#F6FAFF] p-4">
      <div className="bg-white rounded-2xl border p-8 w-full max-w-sm">
        <ShieldCheck className="block w-10 h-10 mx-auto text-[#1E6FD9] mb-3" strokeWidth={1.5} aria-hidden="true" />
        <h1 className="text-xl font-bold mb-1 text-center">Admin check</h1>
        <p className="text-gray-500 text-sm mb-5 text-center">
          To open the admin panel, enter the code we email to <b className="text-gray-800 break-all">{email}</b>.
        </p>

        {!token ? (
          <button
            type="button"
            onClick={send}
            disabled={loading}
            className="w-full py-2.5 bg-[#1E6FD9] hover:bg-[#1558B0] disabled:bg-[#9CC4F0] text-white font-semibold rounded-lg transition text-sm"
          >
            {loading ? "Sending..." : "Send code"}
          </button>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              verify();
            }}
            className="space-y-4"
          >
            <div className="p-3 bg-[#EEF5FD] border border-[#D5E7FB] rounded-lg text-sm text-gray-700">
              We&apos;ve sent a 6-digit code to <b className="text-gray-900 break-all">{sentTo}</b>
            </div>
            <div>
              <label htmlFor="admin-code" className="block text-sm font-medium text-gray-700 mb-1">
                Enter the code
              </label>
              <input
                id="admin-code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                autoFocus
                required
                maxLength={6}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                placeholder="------"
                className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1E6FD9] focus:border-transparent text-lg text-center font-mono tracking-[0.5em]"
              />
              <p className="text-xs text-gray-500 mt-1">Didn&apos;t get it? Check your Spam folder too. The code works for 10 minutes.</p>
            </div>
            <button
              type="submit"
              disabled={loading || code.length !== 6}
              className="w-full py-2.5 bg-[#1E6FD9] hover:bg-[#1558B0] disabled:bg-[#9CC4F0] text-white font-semibold rounded-lg transition text-sm"
            >
              {loading ? "Please wait..." : "Open admin panel"}
            </button>
            <button
              type="button"
              onClick={send}
              disabled={loading || resendIn > 0}
              className="w-full text-sm text-[#1E6FD9] hover:text-[#1558B0] disabled:text-gray-400 font-medium"
            >
              {resendIn > 0 ? `Send a new code in ${resendIn}s` : "Send a new code"}
            </button>
          </form>
        )}

        {error && (
          <p role="alert" className="mt-4 text-sm text-red-600 text-center">
            {error}
          </p>
        )}
        <div className="mt-6">
          <LogoutButton />
        </div>
      </div>
    </div>
  );
}
