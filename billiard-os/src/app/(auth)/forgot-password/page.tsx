"use client";

import { useState } from "react";
import Link from "next/link";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/billiard/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (data.success) setSent(true);
      else setError(data.error || "Something went wrong");
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-8">
      <h1 className="text-2xl font-bold text-gray-900 mb-1">Forgot password</h1>
      {sent ? (
        <>
          <p className="text-gray-600 text-sm mb-6">
            If an account exists for <b>{email}</b>, we have emailed a link to reset your password. The link works for 30 minutes.
            Check your spam folder if you don&apos;t see it.
          </p>
          <Link href="/login" className="block w-full py-2.5 text-center bg-[#1E6FD9] hover:bg-[#1558B0] text-white font-semibold rounded-lg text-sm">
            Back to login
          </Link>
        </>
      ) : (
        <>
          <p className="text-gray-500 text-sm mb-6">Enter your account email and we&apos;ll send you a reset link.</p>
          {error && <div className="mb-4 p-3 bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg">{error}</div>}
          <form onSubmit={submit} className="space-y-4">
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              placeholder="you@billiard.com"
              className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1E6FD9] text-sm"
            />
            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 bg-[#1E6FD9] hover:bg-[#1558B0] disabled:bg-[#9CC4F0] text-white font-semibold rounded-lg text-sm"
            >
              {loading ? "Sending..." : "Send reset link"}
            </button>
          </form>
          <p className="mt-6 text-center text-sm text-gray-500">
            Remembered it?{" "}
            <Link href="/login" className="text-[#1E6FD9] font-medium">Log in</Link>
          </p>
        </>
      )}
    </div>
  );
}
