"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { UserX } from "lucide-react";
import { confirmDialog } from "@/components/dialogs";

interface Row {
  userId: string;
  name: string;
  email: string;
  closedAt: string;
  deleteOn: string;
  businesses: string[];
}

const day = (d: string) => new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

// Owner ne "Delete my account" kiya — 30 din tak yahan dikhta hai. Owner email kare toh "Open again".
export function ClosedAccounts() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [busy, setBusy] = useState("");

  const load = useCallback(() => {
    fetch("/api/admin/closed-accounts")
      .then((r) => r.json())
      .then((j) => setRows(j.success ? j.data : []))
      .catch(() => setRows([]));
  }, []);
  useEffect(load, [load]);

  const open = async (r: Row) => {
    const ok = await confirmDialog(
      `Open ${r.name}'s account again? Do this only if the owner asked from ${r.email}. They and their staff can log in again and nothing is deleted.`,
      { confirmLabel: "Open again" }
    );
    if (!ok) return;
    setBusy(r.userId);
    try {
      const j = await (
        await fetch("/api/admin/closed-accounts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId: r.userId }) })
      ).json();
      if (!j.success) toast.error(j.error || "Could not open the account");
      else {
        toast.success("Account is open again — tell the owner by email");
        load();
      }
    } catch {
      toast.error("Network problem — please try again");
    } finally {
      setBusy("");
    }
  };

  return (
    <section className="bg-white rounded-xl border p-5 sm:p-6 mt-6 grid gap-3">
      <div>
        <h2 className="font-semibold text-[#0B2545] flex items-center gap-2">
          <UserX className="w-5 h-5 text-red-600" aria-hidden="true" /> Closed accounts
        </h2>
        <p className="text-sm text-gray-500 mt-1">
          Owners who chose “Delete my account”. Their data is deleted 30 days after closing. If an owner emails that it was a mistake, open the account again here.
        </p>
      </div>
      {rows === null ? (
        <p className="text-sm text-gray-500">Loading…</p>
      ) : rows.length === 0 ? (
        <p className="text-sm text-gray-500">No closed accounts right now.</p>
      ) : (
        <ul className="divide-y">
          {rows.map((r) => (
            <li key={r.userId} className="py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="font-semibold text-[#0B2545] truncate">{r.name}</p>
                <p className="text-sm text-gray-600 truncate">{r.email}</p>
                <p className="text-xs text-gray-500 mt-0.5">
                  {r.businesses.length ? r.businesses.join(", ") : "No business"} · closed {day(r.closedAt)} · data deleted on {day(r.deleteOn)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => open(r)}
                disabled={busy === r.userId}
                className="h-10 px-4 rounded-lg border border-[#1E6FD9] text-[#1E6FD9] font-semibold text-sm hover:bg-blue-50 disabled:opacity-60"
              >
                {busy === r.userId ? "Opening…" : "Open again"}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
