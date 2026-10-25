"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { CloudOff, RefreshCw, TriangleAlert, X } from "lucide-react";
import { confirmDialog } from "@/components/dialogs";
import {
  OFFLINE_SAVED_EVENT,
  OUTBOX_EVENT,
  discardItem,
  getOutbox,
  offlineBill,
  openBills,
  openOrders,
  pendingCount,
  retryFailed,
  syncOutbox,
  queueSettle,
  warmOfflineCache,
  type OfflineOrder,
  type OutboxItem,
  type PayMethod,
} from "@/lib/offline-queue";
import { printOfflineBill, printOfflineKot } from "@/lib/offline-print";

const METHODS: { key: PayMethod; label: string }[] = [
  { key: "CASH", label: "Cash" },
  { key: "UPI", label: "UPI" },
  { key: "CARD", label: "Card" },
  { key: "OTHER", label: "Other" },
];

const money = (n: number) => `₹${n.toFixed(n % 1 === 0 ? 0 : 2)}`;
const placeOf = (o: OfflineOrder) => (o.mode === "DINE_IN" ? `Table ${o.label}` : o.label);

// Har dashboard page pe — offline orders ki ginti, net aate hi sync, aur offline KOT / bill
export function OfflineBar() {
  const [items, setItems] = useState<OutboxItem[]>([]);
  const [online, setOnline] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [panel, setPanel] = useState(false);
  // Abhi save hua order — "KOT / Bill" wala dialog
  const [saved, setSaved] = useState<OfflineOrder | null>(null);
  // Kis bill (table / parcel) ka payment le rahe hain
  const [settleKey, setSettleKey] = useState<string | null>(null);

  const refresh = useCallback(() => setItems(getOutbox()), []);

  const sync = useCallback(async (manual = false) => {
    if (!getOutbox().length) return;
    const before = pendingCount();
    setSyncing(true);
    try {
      const result = await syncOutbox();
      const left = pendingCount();
      if (result === "login") toast.error("Log in again to send the offline orders");
      else if (before > left && left === 0) toast.success("All offline orders and bills are now on the server");
      else if (manual && result === "offline") toast.error("Still no internet");
    } finally {
      setSyncing(false);
      refresh();
    }
  }, [refresh]);

  useEffect(() => {
    refresh();
    setOnline(navigator.onLine);
    // Page reload offline bhi khule — service worker (push wala hi) pages / files ki copy rakhta hai
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {});
    // Page load ke baad aaram se (pehle asli kaam)
    const warm = setTimeout(warmOfflineCache, 5000);
    const goOnline = () => {
      setOnline(true);
      sync();
    };
    const goOffline = () => setOnline(false);
    const onSaved = (e: Event) => {
      const ref = (e as CustomEvent<string>).detail;
      const o = getOutbox().find((i): i is OfflineOrder => i.kind === "order" && i.ref === ref);
      if (o) setSaved(o);
    };
    // Doosre tab ne queue badli
    const onStorage = (e: StorageEvent) => e.key === "restroos:outbox" && refresh();
    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);
    window.addEventListener(OUTBOX_EVENT, refresh);
    window.addEventListener(OFFLINE_SAVED_EVENT, onSaved);
    window.addEventListener("storage", onStorage);
    sync();
    // navigator.onLine kabhi galat "online" bolta hai (wifi hai, net nahi) — thodi der mein dobara
    const t = setInterval(() => navigator.onLine && sync(), 30_000);
    return () => {
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
      window.removeEventListener(OUTBOX_EVENT, refresh);
      window.removeEventListener(OFFLINE_SAVED_EVENT, onSaved);
      window.removeEventListener("storage", onStorage);
      clearInterval(t);
      clearTimeout(warm);
    };
  }, [refresh, sync]);

  const count = pendingCount(items);
  const failed = items.filter((i) => i.status === "failed");
  const bills = openBills(items);
  const visible = count > 0 || bills.length > 0;

  const discard = async (item: OutboxItem) => {
    const ok = await confirmDialog(
      item.kind === "order"
        ? `Remove ${item.localNo} (${placeOf(item)}) from this device? It will not be sent to the server — enter it again from New Order if it was served.`
        : `Remove the offline payment for ${item.localNo}? It will not be recorded — settle the bill from Billing instead.`,
      { confirmLabel: "Remove", danger: true }
    );
    if (ok) discardItem(item.ref);
  };

  return (
    <>
      {visible && (
        <button
          onClick={() => setPanel(true)}
          className={`fixed left-4 bottom-4 md:left-[calc(var(--sidebar-w,17rem)+1rem)] z-30 h-11 px-4 rounded-full shadow-lg text-sm font-semibold flex items-center gap-2 ${
            failed.length ? "bg-red-600 text-white" : online ? "bg-[#1E6FD9] text-white" : "bg-amber-500 text-black"
          }`}
        >
          {failed.length ? (
            <TriangleAlert className="w-4 h-4" aria-hidden="true" />
          ) : online ? (
            <RefreshCw className={`w-4 h-4 ${syncing ? "animate-spin" : ""}`} aria-hidden="true" />
          ) : (
            <CloudOff className="w-4 h-4" aria-hidden="true" />
          )}
          {failed.length
            ? `${failed.length} offline item${failed.length > 1 ? "s" : ""} need attention`
            : count > 0
              ? `${count} offline item${count > 1 ? "s" : ""} · ${online ? (syncing ? "sending…" : "waiting to send") : "will send when online"}`
              : `${bills.length} offline bill${bills.length > 1 ? "s" : ""} open`}
        </button>
      )}

      {panel && (
        <Sheet title="Offline orders" onClose={() => setPanel(false)}>
          <p className="text-sm text-gray-500 mb-4">
            Saved on this device and sent to the server automatically when the internet is back. Do not log out or clear browser data until this list is empty.
          </p>
          {bills.length > 0 && (
            <div className="mb-5">
              <h3 className="text-sm font-semibold text-gray-500 uppercase tracking-wide mb-2">Open bills</h3>
              <div className="space-y-2">
                {bills.map((list) => {
                  const o = list[0];
                  return (
                    <div key={o.billKey} className="border rounded-xl p-3 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-semibold">{placeOf(o)}</p>
                        <p className="text-xs text-gray-500">{list.length} order{list.length > 1 ? "s" : ""} · {money(offlineBill(list).total)}</p>
                      </div>
                      {o.tableWasBusy ? (
                        <p className="text-xs text-gray-500 max-w-[14rem]">This table had a running bill before going offline — settle it from Billing when online.</p>
                      ) : (
                        <button onClick={() => setSettleKey(o.billKey)} className="h-10 px-4 rounded-lg bg-[#1E6FD9] text-white text-sm font-semibold">
                          Take payment
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
          <h3 className="text-sm font-semibold text-gray-500 uppercase tracking-wide mb-2">Waiting to send</h3>
          {items.filter((i) => !(i.kind === "order" && i.sessionId)).length === 0 ? (
            <p className="text-sm text-gray-400 py-4 text-center">Everything has been sent</p>
          ) : (
            <div className="space-y-2">
              {items
                .filter((i) => !(i.kind === "order" && i.sessionId))
                .map((i) => (
                  <div key={i.ref} className={`border rounded-xl p-3 ${i.status === "failed" ? "border-red-300 bg-red-50" : ""}`}>
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-medium text-sm">
                          {i.kind === "order" ? `Order ${i.localNo} · ${placeOf(i)}` : `Payment ${i.localNo} · ${METHODS.find((m) => m.key === i.paymentMethod)?.label}`}
                        </p>
                        <p className="text-xs text-gray-500">
                          {new Date(i.createdAt).toLocaleTimeString("en-IN", { timeStyle: "short" })} ·{" "}
                          {i.kind === "order" ? `${i.lines.reduce((a, l) => a + l.quantity, 0)} items · ${money(i.subtotal)}` : money(i.total)}
                        </p>
                        {i.error && <p className="text-xs text-red-700 mt-1">{i.error}</p>}
                      </div>
                      <div className="flex gap-1">
                        {i.kind === "order" && (
                          <button onClick={() => printOfflineKot(i)} className="h-9 px-3 rounded-lg border text-xs font-medium">KOT</button>
                        )}
                        <button onClick={() => discard(i)} className="h-9 px-3 rounded-lg border text-xs font-medium text-red-700">Remove</button>
                      </div>
                    </div>
                  </div>
                ))}
            </div>
          )}
          <div className="flex gap-2 mt-4">
            {failed.length > 0 && (
              <button onClick={() => { retryFailed(); sync(true); }} className="flex-1 h-11 rounded-lg border font-semibold text-sm">
                Retry failed
              </button>
            )}
            <button onClick={() => sync(true)} disabled={syncing} className="flex-1 h-11 rounded-lg bg-[#1E6FD9] text-white font-semibold text-sm disabled:opacity-50">
              {syncing ? "Sending…" : "Send now"}
            </button>
          </div>
        </Sheet>
      )}

      {saved && (
        <Sheet title={`Saved offline · ${saved.localNo}`} onClose={() => setSaved(null)}>
          <p className="text-sm text-gray-600 mb-4">
            {placeOf(saved)} — {money(saved.subtotal)} + tax. No internet, so the order is saved on this device and will reach the kitchen screen and reports once you are back online.
          </p>
          <div className="space-y-2">
            <button onClick={() => printOfflineKot(saved)} className="w-full h-12 rounded-xl border-2 border-[#1E6FD9] text-[#1E6FD9] font-semibold">
              Print KOT for the kitchen
            </button>
            {!saved.tableWasBusy && (
              <button onClick={() => { setSettleKey(saved.billKey); setSaved(null); }} className="w-full h-12 rounded-xl bg-[#1E6FD9] text-white font-semibold">
                Take payment &amp; print bill
              </button>
            )}
            <button onClick={() => setSaved(null)} className="w-full h-11 rounded-xl text-gray-600 font-medium">
              {saved.mode === "DINE_IN" ? "Later (customer is still eating)" : "Done"}
            </button>
          </div>
        </Sheet>
      )}

      {settleKey && <SettleSheet billKey={settleKey} onClose={() => setSettleKey(null)} />}
    </>
  );
}

function SettleSheet({ billKey, onClose }: { billKey: string; onClose: () => void }) {
  const orders = openOrders(billKey);
  const [method, setMethod] = useState<PayMethod>("CASH");
  if (!orders.length) return null;
  const bill = offlineBill(orders);
  const first = orders[0];

  const confirm = async () => {
    const r = queueSettle(billKey, method);
    if (!r) return onClose();
    await printOfflineBill(r.orders, method);
    toast.success(`${placeOf(first)} paid — the GST bill will be created when you are back online`);
    onClose();
  };

  return (
    <Sheet title={`Payment · ${placeOf(first)}`} onClose={onClose}>
      <div className="text-sm space-y-1 mb-4">
        {orders.flatMap((o) => o.lines).map((l, i) => (
          <div key={i} className="flex justify-between gap-2">
            <span>{l.quantity} × {l.name}{l.variant ? ` (${l.variant})` : ""}</span>
            <span>{money(l.total)}</span>
          </div>
        ))}
        <div className="border-t pt-2 mt-2 flex justify-between text-gray-500"><span>Subtotal</span><span>{money(bill.subtotal)}</span></div>
        {bill.serviceCharge > 0 && <div className="flex justify-between text-gray-500"><span>Service charge</span><span>{money(bill.serviceCharge)}</span></div>}
        {bill.deliveryCharge > 0 && <div className="flex justify-between text-gray-500"><span>Delivery charge</span><span>{money(bill.deliveryCharge)}</span></div>}
        {bill.taxAmount > 0 && <div className="flex justify-between text-gray-500"><span>{first.taxLabel} ({first.taxPercent}%)</span><span>{money(bill.taxAmount)}</span></div>}
        <div className="flex justify-between font-bold text-lg"><span>Total</span><span>{money(bill.total)}</span></div>
      </div>
      <p className="text-sm font-semibold mb-2">Paid by</p>
      <div className="grid grid-cols-4 gap-2 mb-3">
        {METHODS.map((m) => (
          <button key={m.key} onClick={() => setMethod(m.key)}
            className={`h-11 rounded-lg border text-sm font-semibold ${method === m.key ? "bg-[#1E6FD9] border-[#1E6FD9] text-white" : "bg-white text-gray-700"}`}>
            {m.label}
          </button>
        ))}
      </div>
      <p className="text-xs text-gray-500 mb-4">
        Offline: no discount or rewards. Offers (Happy Hour etc.) are checked on sync — if the server total differs, the bill stays open for you to settle from Billing.
      </p>
      <button onClick={confirm} className="w-full h-12 rounded-xl bg-[#1E6FD9] text-white font-semibold">
        Paid {money(bill.total)} · Print bill
      </button>
    </Sheet>
  );
}

function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[70] bg-black/50 flex items-end sm:items-center justify-center" onClick={onClose}>
      <div role="dialog" aria-label={title} className="bg-white w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl p-5 max-h-[85vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-2 mb-3">
          <h2 className="font-bold text-lg">{title}</h2>
          <button onClick={onClose} aria-label="Close" className="w-10 h-10 -mr-2 -mt-2 flex items-center justify-center text-gray-400">
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
