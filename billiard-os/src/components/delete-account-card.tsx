"use client";

import { useEffect, useState } from "react";
import { AlertTriangle } from "lucide-react";

// DPDP — Settings ke neeche "Delete my account" (sirf owner ko dikhta hai). Password + "DELETE" likhne ke baad hi.
// base = app ka basePath ("" / "/hotel" / "/billiard" / "/gym"). Server: /api/account/delete → lib/account-delete.ts
export function DeleteAccountCard({ base = "" }: { base?: string }) {
  const [isOwner, setIsOwner] = useState(false);
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [closedTill, setClosedTill] = useState("");

  useEffect(() => {
    fetch(`${base}/api/auth/me`)
      .then((r) => r.json())
      .then((j) => setIsOwner(j?.data?.role === "OWNER"))
      .catch(() => {});
  }, [base]);

  // Esc se box band (jab tak account band nahi hua aur request chal nahi rahi)
  useEffect(() => {
    if (!open || closedTill || busy) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      setPassword("");
      setConfirm("");
      setError("");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, closedTill, busy]);
  if (!isOwner) return null;

  async function remove() {
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`${base}/api/account/delete`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password, confirm }),
      });
      const j = await res.json().catch(() => null);
      if (!res.ok || !j?.success) throw new Error(j?.error || "Something went wrong. Please try again.");
      setClosedTill(
        new Date(j.data.purgeAfter).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-6 border border-red-200 bg-red-50/40 rounded-xl p-4">
      <h3 className="font-semibold text-red-700">Delete my account</h3>
      <p className="text-sm text-gray-600 mt-1">
        Closes your AADANT28 account in all apps (restaurant, hotel, billiard and gym) and deletes your data after 30 days.
      </p>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mt-3 px-4 py-2 rounded-lg border border-red-300 text-red-700 font-semibold text-sm hover:bg-red-50"
      >
        Delete my account
      </button>

      {open && (
        <div role="dialog" aria-modal="true" aria-labelledby="delete-account-title" className="fixed inset-0 z-[70] bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md p-5 max-h-[90vh] overflow-y-auto">
            {closedTill ? (
              <>
                <h2 id="delete-account-title" className="text-lg font-bold">Your account is closed</h2>
                <p className="text-sm text-gray-600 mt-2">
                  We have sent you an email. Your data will be deleted on <b>{closedTill}</b>. If this was a mistake, email
                  support@aadant28.in before then.
                </p>
                <button type="button" onClick={() => (window.location.href = "/")} className="mt-4 w-full py-2.5 rounded-lg bg-[#1E6FD9] text-white font-semibold">
                  OK
                </button>
              </>
            ) : (
              <>
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-5 h-5 text-red-600" aria-hidden="true" />
                  <h2 id="delete-account-title" className="text-lg font-bold">Delete your account?</h2>
                </div>
                <ul className="text-sm text-gray-700 mt-3 space-y-1.5 list-disc pl-5">
                  <li>You and your staff are logged out and cannot log in.</li>
                  <li>Your business pages (QR menu, booking and joining links) stop working.</li>
                  <li>After 30 days we delete your personal data and your customers&apos; data.</li>
                  <li>Bills and tax invoices are kept as GST law requires, and a hotel&apos;s guest register is kept as the law requires.</li>
                  <li>Changed your mind? Email support@aadant28.in within 30 days.</li>
                </ul>
                <label className="block text-sm font-medium text-gray-700 mt-4">
                  Your password
                  <input
                    type="password"
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="mt-1 w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                  />
                </label>
                <label className="block text-sm font-medium text-gray-700 mt-3">
                  Type DELETE to confirm
                  <input
                    type="text"
                    autoComplete="off"
                    value={confirm}
                    onChange={(e) => setConfirm(e.target.value)}
                    className="mt-1 w-full px-3 py-2 border border-gray-300 rounded-lg text-sm font-mono"
                  />
                </label>
                {error && (
                  <p role="alert" className="text-sm text-red-600 mt-3">
                    {error}
                  </p>
                )}
                <div className="flex gap-2 mt-4">
                  <button
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      setPassword("");
                      setConfirm("");
                      setError("");
                    }}
                    disabled={busy}
                    className="flex-1 py-2.5 rounded-lg border border-gray-300 font-semibold text-sm"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={remove}
                    disabled={busy || !password || confirm !== "DELETE"}
                    className="flex-1 py-2.5 rounded-lg bg-red-600 hover:bg-red-700 disabled:bg-red-300 text-white font-semibold text-sm"
                  >
                    {busy ? "Please wait..." : "Delete my account"}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
