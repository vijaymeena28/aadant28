"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CircleCheck } from "lucide-react";

function ResetForm() {
  const token = useSearchParams().get("token") || "";
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password !== confirm) return setError("Passwords do not match");
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/billiard/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password }),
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

  if (!token) {
    return (
      <p className="text-sm text-gray-600">
        This reset link is not valid. <Link href="/forgot-password" className="text-[#1E6FD9] font-medium">Request a new one</Link>.
      </p>
    );
  }

  if (done) {
    return (
      <>
        <p className="text-sm text-gray-600 mb-6"><CircleCheck className="w-4 h-4" aria-hidden="true" /> Your password has been changed. You can now log in with your new password.</p>
        <Link href="/login" className="block w-full py-2.5 text-center bg-[#1E6FD9] hover:bg-[#1558B0] text-white font-semibold rounded-lg text-sm">
          Log in
        </Link>
      </>
    );
  }

  return (
    <>
      {error && (
        <div className="mb-4 p-3 bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg">
          {error}{" "}
          {/expired|not valid/i.test(error) && <Link href="/forgot-password" className="underline">Request a new link</Link>}
        </div>
      )}
      <form onSubmit={submit} className="space-y-4">
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          minLength={8}
          placeholder="New password (min 8 characters)"
          autoComplete="new-password"
          className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1E6FD9] text-sm"
        />
        <input
          type="password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          required
          placeholder="Confirm new password"
          autoComplete="new-password"
          className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1E6FD9] text-sm"
        />
        <button type="submit" disabled={loading} className="w-full py-2.5 bg-[#1E6FD9] hover:bg-[#1558B0] disabled:bg-[#9CC4F0] text-white font-semibold rounded-lg text-sm">
          {loading ? "Saving..." : "Set new password"}
        </button>
      </form>
    </>
  );
}

export default function ResetPasswordPage() {
  return (
    <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-8">
      <h1 className="text-2xl font-bold text-gray-900 mb-4">Set a new password</h1>
      <Suspense fallback={<p className="text-sm text-gray-500">Loading...</p>}>
        <ResetForm />
      </Suspense>
    </div>
  );
}
