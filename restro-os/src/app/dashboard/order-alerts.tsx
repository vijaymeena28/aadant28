"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useOrderAlert } from "@/lib/use-order-alert";
import { usePolling } from "@/lib/use-polling";
import { disablePush, enablePush, getPushSubscription, pushSupported } from "@/lib/push-client";

// Orders/KOT page status badle toh ye event bhejte hain — ring turant band ho
export const ORDERS_CHANGED_EVENT = "restroos:orders-changed";

// Har dashboard page pe — naya order aaye toh ring (jab tak accept/cancel na ho)
export function OrderAlerts() {
  const pathname = usePathname();
  const [pendingIds, setPendingIds] = useState<string[]>([]);
  const [pushOn, setPushOn] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [canPush, setCanPush] = useState(false);
  const { soundOn, enableSound, disableSound } = useOrderAlert(pendingIds);

  const fetchPending = useCallback(async () => {
    try {
      const res = await fetch("/api/orders/pending");
      const data = await res.json();
      if (data.success) setPendingIds(data.data);
    } catch {}
  }, []);

  // Chhupe tab mein bhi chalta hai (dheere) — naye order ki ring na chhoote
  usePolling(fetchPending, 5000, { hiddenMs: 15000 });

  useEffect(() => {
    window.addEventListener(ORDERS_CHANGED_EVENT, fetchPending);
    return () => window.removeEventListener(ORDERS_CHANGED_EVENT, fetchPending);
  }, [fetchPending]);

  useEffect(() => {
    setCanPush(pushSupported());
    getPushSubscription()
      .then((sub) => setPushOn(!!sub && Notification.permission === "granted"))
      .catch(() => {});
  }, []);

  const togglePush = async () => {
    setPushBusy(true);
    try {
      if (pushOn) {
        await disablePush();
        setPushOn(false);
      } else {
        const result = await enablePush();
        if (result.ok) setPushOn(true);
        else alert(result.error);
      }
    } catch {
      alert("Could not enable notifications. Please try again.");
    } finally {
      setPushBusy(false);
    }
  };

  const onOrdersPage = pathname === "/dashboard/orders" || pathname === "/dashboard/kot";

  return (
    <div className="fixed bottom-4 right-4 z-30 flex flex-col items-end gap-2">
      {pendingIds.length > 0 && !onOrdersPage && (
        <Link
          href="/dashboard/orders"
          className="px-4 py-3 bg-red-600 text-white font-bold rounded-xl shadow-lg animate-pulse"
        >
          🔔 {pendingIds.length} order{pendingIds.length > 1 ? "s" : ""} need attention — view →
        </Link>
      )}
      <div className="flex gap-2">
        {canPush && (
          <button
            onClick={togglePush}
            disabled={pushBusy}
            className={`px-3 py-2 rounded-lg text-xs font-medium shadow border transition ${
              pushOn ? "bg-white text-green-700" : "bg-white text-gray-600"
            }`}
          >
            {pushBusy ? "..." : pushOn ? "📲 Phone alert ON" : "📲 Phone alert OFF"}
          </button>
        )}
        <button
          onClick={soundOn ? disableSound : enableSound}
          className={`px-3 py-2 rounded-lg text-xs font-medium shadow transition ${
            soundOn ? "bg-green-600 text-white" : "bg-red-600 text-white animate-pulse"
          }`}
        >
          {soundOn ? "🔔 Sound ON" : "🔕 Sound OFF — click to enable"}
        </button>
      </div>
    </div>
  );
}
