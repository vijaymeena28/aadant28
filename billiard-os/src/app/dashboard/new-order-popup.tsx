"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { BellRing, CircleCheck, CreditCard, Droplet, Hand, IndianRupee, ReceiptText, Smartphone, X, type LucideIcon } from "lucide-react";
import { CALL_LABEL, type CallType } from "@/lib/table-calls";
import { placeLabel } from "@/lib/place-label";

// Customer ke QR order ka popup — dashboard ke har page pe, payment ka tareeka saaf.
// Accept / ✕ dabane tak rehta hai. Staff ke apne (New Order screen) orders pe nahi.

export interface PendingOrder {
  id: string;
  orderNumber: number;
  status: string;
  total: number;
  paymentMode: string;
  paidOnline: boolean;
  createdAt: string;
  tableLabel: string;
  customerName: string | null;
  items: { name: string; quantity: number }[];
  byStaff: boolean;
  round?: number;
}

export interface TableCallAlert {
  id: string;
  type: CallType;
  tableLabel: string;
  createdAt: string;
}

const CALL_ICON: Record<CallType, LucideIcon> = { WAITER: Hand, WATER: Droplet, BILL: ReceiptText };

const MAX_SHOWN = 3;

function payInfo(o: PendingOrder): { icon: LucideIcon; title: string; text: string; cls: string; verify?: boolean } {
  const amt = `₹${o.total.toFixed(0)}`;
  if (o.paidOnline) {
    return { icon: CircleCheck, title: "Paid online ✓", text: `${amt} already received`, cls: "bg-emerald-50 border-emerald-200 text-emerald-800" };
  }
  if (o.paymentMode === "UPI_DIRECT") {
    return {
      icon: Smartphone,
      title: "UPI — verify payment",
      text: `Customer says they paid ${amt}. Check your UPI app.`,
      cls: "bg-amber-50 border-amber-300 text-amber-900",
      verify: true,
    };
  }
  if (o.paymentMode === "RAZORPAY_OWN" || o.paymentMode === "RAZORPAY_PLATFORM") {
    return { icon: CreditCard, title: "Online payment", text: `${amt} — payment in progress`, cls: "bg-sky-50 border-sky-200 text-sky-900" };
  }
  return { icon: IndianRupee, title: "Pay at counter", text: "Collect cash or card when they leave", cls: "bg-blue-50 border-blue-200 text-blue-900" };
}

function ago(iso: string) {
  const m = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60000));
  return m === 0 ? "just now" : `${m} min ago`;
}

export function NewOrderPopups({
  orders,
  calls = [],
  canConfirm,
  onChanged,
}: {
  orders: PendingOrder[];
  calls?: TableCallAlert[];
  canConfirm: boolean;
  onChanged: () => void;
}) {
  const router = useRouter();
  const [dismissed, setDismissed] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<string | null>(null);

  const shown = orders.filter((o) => !o.byStaff && !dismissed.has(o.id));
  const openCalls = calls.filter((c) => !dismissed.has(c.id));
  if (shown.length === 0 && openCalls.length === 0) return null;
  const visible = shown.slice(-MAX_SHOWN).reverse(); // naya sabse upar

  const dismiss = (id: string) => setDismissed((prev) => new Set(prev).add(id));
  // Galti pe popup wapas
  const undismiss = (id: string) =>
    setDismissed((prev) => {
      const next = new Set(prev);
      next.delete(id);
      return next;
    });

  const act = async (o: PendingOrder, kind: "accept" | "received" | "rejected") => {
    if (busy) return;
    // Accept — popup turant hate (server peeche se). Paise wale (UPI confirm) — jawab ka intezaar
    const instant = kind === "accept";
    if (instant) dismiss(o.id);
    else setBusy(o.id);
    try {
      const res =
        kind === "accept"
          ? await fetch("/billiard/api/orders", {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ orderId: o.id, status: "ACCEPTED" }),
            })
          : await fetch("/billiard/api/payments", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ orderId: o.id, received: kind === "received" }),
            });
      const data = await res.json();
      if (!data.success) {
        toast.error(data.error || "Could not update the order");
        if (instant) undismiss(o.id);
      } else {
        toast.success(
          kind === "accept" ? `Order #${o.orderNumber} accepted` : kind === "received" ? "Payment confirmed — order sent to kitchen" : "Order cancelled"
        );
        dismiss(o.id);
      }
      window.dispatchEvent(new Event("restroos:orders-changed"));
      onChanged();
    } catch {
      toast.error("Network problem — please try again");
      if (instant) undismiss(o.id);
    } finally {
      setBusy(null);
    }
  };

  // Table call "Done" — sab staff ki screen se hat jaati hai, customer ko "Staff aa raha hai ✓"
  // Turant hate — galti pe wapas
  const callDone = async (c: TableCallAlert) => {
    dismiss(c.id);
    try {
      const res = await fetch("/billiard/api/table-calls", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: c.id }) });
      const data = await res.json();
      if (!data.success) {
        toast.error(data.error || "Could not update");
        undismiss(c.id);
      }
      onChanged();
    } catch {
      toast.error("Network problem — please try again");
      undismiss(c.id);
    }
  };

  return (
    <div className="fixed top-3 sm:top-4 left-1/2 -translate-x-1/2 z-[70] w-[min(26rem,calc(100%-1.5rem))] space-y-2" aria-live="polite">
      {openCalls.slice(0, 4).map((c) => {
        const Icon = CALL_ICON[c.type] ?? Hand;
        return (
          <div key={c.id} role="alertdialog" aria-label={`${placeLabel(c.tableLabel)}: ${CALL_LABEL[c.type]}`} className="rounded-2xl bg-amber-50 border-2 border-amber-300 shadow-2xl p-3 flex items-center gap-3 animate-[pop_.2s_ease-out]">
            <span className="w-10 h-10 rounded-xl bg-amber-400 text-white flex items-center justify-center shrink-0">
              <Icon className="w-5 h-5" aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-bold text-gray-900">{placeLabel(c.tableLabel)} — {CALL_LABEL[c.type] ?? "Needs attention"}</p>
              <p className="text-xs text-gray-600">{ago(c.createdAt)}</p>
            </div>
            <button
              onClick={() => callDone(c)}
              className="h-10 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-sm font-semibold shrink-0"
            >
              Done
            </button>
          </div>
        );
      })}
      {visible.map((o) => {
        const pay = payInfo(o);
        const verify = pay.verify && o.status === "AWAITING_PAYMENT";
        return (
          <div key={o.id} role="alertdialog" aria-label={`New order ${o.orderNumber}`} className="rounded-2xl bg-white border border-gray-200 shadow-2xl p-4 animate-[pop_.2s_ease-out]">
            <div className="flex items-start gap-3">
              <span className="w-10 h-10 rounded-xl bg-red-50 text-red-600 flex items-center justify-center shrink-0">
                <BellRing className="w-5 h-5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-bold text-gray-900">
                  {(o.round ?? 1) > 1 ? `${placeLabel(o.tableLabel)} — extra order (Round ${o.round})` : `New order #${o.orderNumber} · ${placeLabel(o.tableLabel)}`}
                </p>
                <p className="text-xs text-gray-500">
                  {o.customerName ? `${o.customerName} · ` : ""}
                  {(() => {
                    const n = o.items.reduce((a, i) => a + i.quantity, 0);
                    return `${n} item${n === 1 ? "" : "s"}`;
                  })()}{" "}
                  · ₹{o.total.toFixed(0)} · {ago(o.createdAt)}
                </p>
                <p className="text-sm text-gray-700 mt-1 truncate">{o.items.map((i) => `${i.quantity}× ${i.name}`).join(", ")}</p>
              </div>
              <button onClick={() => dismiss(o.id)} aria-label="Close" className="w-8 h-8 -mr-1 -mt-1 rounded-lg flex items-center justify-center text-gray-400 hover:bg-gray-100">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className={`mt-3 flex items-center gap-2.5 rounded-xl border px-3 py-2.5 ${pay.cls}`}>
              <pay.icon className="w-5 h-5 shrink-0" />
              <div>
                <p className="text-sm font-bold uppercase tracking-wide">{pay.title}</p>
                <p className="text-xs">{pay.text}</p>
              </div>
            </div>

            <div className={`mt-3 flex gap-2 ${busy === o.id ? "opacity-60 pointer-events-none" : ""}`}>
              {verify ? (
                canConfirm ? (
                  <>
                    <button onClick={() => act(o, "received")} className="flex-1 h-10 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold">
                      Received
                    </button>
                    <button onClick={() => act(o, "rejected")} className="h-10 px-3 rounded-lg bg-red-50 text-red-600 text-sm font-semibold">
                      Not received
                    </button>
                  </>
                ) : (
                  <p className="flex-1 text-xs text-gray-500 self-center">Ask the owner or cashier to confirm this payment.</p>
                )
              ) : (
                <button onClick={() => act(o, "accept")} className="flex-1 h-10 rounded-lg bg-[#1E6FD9] hover:bg-[#1558B0] text-white text-sm font-semibold">
                  Accept order
                </button>
              )}
              <button
                onClick={() => {
                  dismiss(o.id);
                  router.push("/dashboard/orders");
                }}
                className="h-10 px-4 rounded-lg border border-gray-200 text-sm font-semibold text-gray-700 hover:bg-gray-50"
              >
                View
              </button>
            </div>
          </div>
        );
      })}
      {shown.length > MAX_SHOWN && (
        <p className="text-center text-xs font-semibold text-white bg-gray-900/80 rounded-full py-1.5">
          +{shown.length - MAX_SHOWN} more new order{shown.length - MAX_SHOWN > 1 ? "s" : ""} in Live Orders
        </p>
      )}
    </div>
  );
}
