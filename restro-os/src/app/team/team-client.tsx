"use client";

import { useState } from "react";
import { KeyRound, LogOut } from "lucide-react";
import { PasswordInput } from "@/components/password-input";
import { clearPageCache } from "@/lib/page-cache";
import { teamLogout } from "@/lib/team-logout";

export function TeamLogoutButton() {
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        await teamLogout();
        clearPageCache();
        window.location.assign("/team/login");
      }}
      className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg text-sm font-medium bg-white/10 hover:bg-white/20 text-white disabled:opacity-60"
    >
      <LogOut className="w-4 h-4" aria-hidden="true" /> Logout
    </button>
  );
}

// Admin ka diya password → apna password
export function TeamPasswordForm() {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSaving(true);
    try {
      const res = await fetch("/api/team/password", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ currentPassword: current, newPassword: next }) });
      const j = await res.json();
      if (j.success) return window.location.assign("/team");
      setError(j.error || "Could not save");
    } catch {
      setError("Network problem. Please try again.");
    }
    setSaving(false);
  };

  return (
    <form onSubmit={submit} className="bg-white rounded-2xl border p-6 grid gap-4">
      <label className="grid gap-1 text-sm font-medium text-gray-700">
        Current password
        <PasswordInput value={current} onChange={(e) => setCurrent(e.target.value)} autoComplete="current-password" />
      </label>
      <label className="grid gap-1 text-sm font-medium text-gray-700">
        New password (at least 8 characters)
        <PasswordInput value={next} onChange={(e) => setNext(e.target.value)} minLength={8} autoComplete="new-password" />
      </label>
      {error && (
        <p className="text-sm text-red-600" role="alert">
          {error}
        </p>
      )}
      <button type="submit" disabled={saving} className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-[#1E6FD9] hover:bg-[#1558B0] disabled:opacity-60 text-white font-semibold">
        <KeyRound className="w-4 h-4" aria-hidden="true" /> {saving ? "Saving…" : "Save password"}
      </button>
    </form>
  );
}
