"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { BellRing, Check, Droplet, Hand, ReceiptText, X, type LucideIcon } from "lucide-react";
import type { CallType } from "@/lib/table-calls";

interface CallState {
  id: string;
  type: CallType;
  status: "OPEN" | "DONE";
}

const OPTIONS: { type: CallType; label: string; icon: LucideIcon }[] = [
  { type: "WAITER", label: "Call waiter", icon: Hand },
  { type: "WATER", label: "Water", icon: Droplet },
  { type: "BILL", label: "Bring bill", icon: ReceiptText },
];

// Customer QR menu — Waiter bulao / Paani / Bill lao. Staff "Done" kare toh "Staff is coming ✓"
function useTableCalls(tableQrId: string) {
  const [calls, setCalls] = useState<CallState[]>([]);
  const [sending, setSending] = useState<CallType | null>(null);

  const refresh = useCallback(async () => {
    try {
      const j = await (await fetch(`/billiard/api/public/table-call?tableQrId=${tableQrId}`)).json();
      if (j.success) setCalls(j.data);
    } catch {}
  }, [tableQrId]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  // Khuli call ho tabhi status check (har 8 sec)
  const hasOpen = calls.some((c) => c.status === "OPEN");
  useEffect(() => {
    if (!hasOpen) return;
    const t = setInterval(refresh, 8000);
    return () => clearInterval(t);
  }, [hasOpen, refresh]);

  const send = async (type: CallType) => {
    if (sending) return;
    setSending(type);
    try {
      const j = await (
        await fetch("/billiard/api/public/table-call", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tableQrId, type }) })
      ).json();
      if (!j.success) toast.error(j.error || "Could not send. Please try again.");
      else {
        toast.success(j.data.repeated ? "Already sent — staff has been notified" : "Sent! Staff has been notified");
        await refresh();
      }
    } catch {
      toast.error("Network problem — please try again");
    } finally {
      setSending(null);
    }
  };

  // Har type ka sabse naya haal
  const stateOf = (type: CallType) => calls.find((c) => c.type === type)?.status ?? null;
  return { send, sending, stateOf };
}

function CallButtons({ tableQrId, big }: { tableQrId: string; big?: boolean }) {
  const { send, sending, stateOf } = useTableCalls(tableQrId);
  return (
    <div className="grid grid-cols-3 gap-2">
      {OPTIONS.map(({ type, label, icon: Icon }) => {
        const st = stateOf(type);
        return (
          <button
            key={type}
            onClick={() => send(type)}
            disabled={sending === type}
            className={`rounded-xl border flex flex-col items-center justify-center gap-1 font-semibold transition disabled:opacity-60 ${big ? "h-20 text-sm" : "h-[72px] text-xs"} ${
              st === "DONE" ? "bg-emerald-50 border-emerald-200 text-emerald-700" : st === "OPEN" ? "bg-amber-50 border-amber-300 text-amber-800" : "bg-white border-gray-200 text-gray-800 hover:bg-gray-50"
            }`}
          >
            {st === "DONE" ? <Check className="w-5 h-5" aria-hidden="true" /> : <Icon className="w-5 h-5" aria-hidden="true" />}
            <span>{label}</span>
            {st && <span className="text-[10px] font-medium leading-none">{st === "DONE" ? "Staff is coming ✓" : "Sent · waiting"}</span>}
          </button>
        );
      })}
    </div>
  );
}

// Home screen pe — seedhe 3 button
export function CallStaffRow({ tableQrId }: { tableQrId: string }) {
  return (
    <div>
      <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Need something?</p>
      <CallButtons tableQrId={tableQrId} big />
    </div>
  );
}

// Menu header mein chhota button — sheet mein 3 option
export function CallStaffButton({ tableQrId }: { tableQrId: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)} className="h-10 px-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold flex items-center gap-1.5">
        <BellRing className="w-4 h-4" aria-hidden="true" /> Call staff
      </button>
      {open && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center" onClick={() => setOpen(false)}>
          <div className="bg-white w-full max-w-lg rounded-t-2xl sm:rounded-2xl p-5" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold">Need something?</h2>
              <button onClick={() => setOpen(false)} aria-label="Close" className="w-11 h-11 rounded-xl flex items-center justify-center text-gray-500 hover:bg-gray-100">
                <X className="w-6 h-6" />
              </button>
            </div>
            <CallButtons tableQrId={tableQrId} big />
          </div>
        </div>
      )}
    </>
  );
}
