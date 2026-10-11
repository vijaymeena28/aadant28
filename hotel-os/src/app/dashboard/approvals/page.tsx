"use client";

import { useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { BadgePercent } from "lucide-react";
import { usePolling } from "@/lib/use-polling";
import { PageSkeleton } from "@/app/dashboard/page-skeleton";
import { api, btnPrimary, inr, peekApi } from "@/lib/hotel/ui";

// Discount ki manzoori — owner aur jinhe Staff page pe "Can give discount" mila hai
interface Req {
  id: string;
  kind: "DISCOUNT" | "RATE";
  status: "PENDING" | "APPROVED" | "REJECTED";
  amount: number;
  oldRate: number | null;
  reason: string | null;
  requestedBy: string;
  decidedBy: string;
  createdAt: string;
  decidedAt: string | null;
  bookingId: string;
  bookingNumber: string;
  roomNumber: string;
  guestName: string;
  roomType: string;
  typeRate: number | null;
}

const when = (iso: string) => new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

function what(r: Req) {
  return r.kind === "RATE"
    ? `Rate ${r.oldRate != null ? `${inr(r.oldRate)} → ` : ""}${inr(r.amount)} / night`
    : `Discount ${inr(r.amount)} on the bill`;
}

export default function ApprovalsPage() {
  const [view, setView] = useState<"open" | "done">("open");
  const [rows, setRows] = useState<Req[] | null>(() => peekApi<Req[]>("/hotel/api/discount-requests?view=open"));
  const [denied, setDenied] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = async () => {
    const r = await api<Req[]>(`/hotel/api/discount-requests?view=${view}`);
    if (r.ok) setRows(r.data);
    else setDenied(r.error);
  };
  usePolling(load, 15000, { key: view });

  const decide = async (r: Req, action: "approve" | "reject") => {
    setBusyId(r.id);
    const res = await api<{ message: string }>(`/hotel/api/discount-requests/${r.id}`, "PATCH", { action });
    setBusyId(null);
    if (!res.ok) toast.error(res.error);
    else toast.success(res.data.message);
    load();
  };

  if (denied) return <p className="bg-white rounded-xl border p-8 text-center text-gray-600">{denied}</p>;
  if (!rows) return <PageSkeleton />;

  return (
    <div className="max-w-3xl">
      <h1 className="text-2xl font-bold text-gray-900 mb-1">Approvals</h1>
      <p className="text-gray-500 mb-4">Discounts and lower rates asked by staff. They reach the bill only after you approve.</p>

      <div className="flex gap-1 bg-gray-100 rounded-xl p-1 mb-4 w-fit">
        {(["open", "done"] as const).map((v) => (
          <button key={v} onClick={() => { setView(v); setRows(null); }}
            className={`px-3 py-1.5 rounded-lg text-sm font-medium ${view === v ? "bg-white shadow-sm" : "text-gray-600"}`}>
            {v === "open" ? "Waiting" : "Decided"}
          </button>
        ))}
      </div>

      {rows.length === 0 ? (
        <div className="bg-white rounded-xl border border-gray-200 p-10 text-center text-gray-500">
          <BadgePercent className="w-10 h-10 mx-auto text-gray-300 mb-3" strokeWidth={1.5} aria-hidden="true" />
          {view === "open" ? "Nothing waiting for approval." : "No decisions yet."}
        </div>
      ) : (
        <div className="grid gap-3">
          {rows.map((r) => (
            <div key={r.id} className={`bg-white rounded-xl border-2 p-4 ${r.status === "PENDING" ? "border-amber-300" : "border-gray-200"}`}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold text-gray-900">{what(r)}</p>
                  <p className="text-sm text-gray-600">
                    <Link href={`/dashboard/bookings/${r.bookingId}`} className="text-[#1558B0] underline">{r.bookingNumber}</Link> · Room {r.roomNumber} · {r.guestName} · {r.roomType}
                    {r.typeRate != null ? ` (list rate ${inr(r.typeRate)})` : ""}
                  </p>
                  <p className="text-xs text-gray-500 mt-0.5">Asked by {r.requestedBy || "staff"} · {when(r.createdAt)}</p>
                  {r.reason && <p className="text-sm bg-gray-50 rounded-lg px-2 py-1 mt-1">{r.reason}</p>}
                  {r.status !== "PENDING" && (
                    <p className={`text-xs font-semibold mt-1 ${r.status === "APPROVED" ? "text-green-700" : "text-red-600"}`}>
                      {r.status === "APPROVED" ? "Approved" : "Rejected"} by {r.decidedBy} {r.decidedAt ? `· ${when(r.decidedAt)}` : ""}
                    </p>
                  )}
                </div>
                {r.status === "PENDING" && (
                  <div className="flex gap-2">
                    <button disabled={busyId === r.id} onClick={() => decide(r, "approve")} className={btnPrimary}>Approve</button>
                    <button disabled={busyId === r.id} onClick={() => decide(r, "reject")} className="px-4 py-2.5 bg-red-50 hover:bg-red-100 text-red-600 font-medium rounded-lg text-sm">Reject</button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
