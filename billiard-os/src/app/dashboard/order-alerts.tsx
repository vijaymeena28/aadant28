"use client";

import { toast } from "sonner";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useOrderAlert } from "@/lib/use-order-alert";
import { useVoiceAlerts } from "@/lib/use-voice-alerts";
import { usePolling } from "@/lib/use-polling";
import { disablePush, enablePush, getPushSubscription, pushSupported } from "@/lib/push-client";
import { Bell, BellOff, Smartphone, Volume2, VolumeX } from "lucide-react";
import { NewOrderPopups, type PendingOrder, type TableCallAlert } from "./new-order-popup";
import { PrinterControl } from "./printer-control";

// Orders/KOT page status badle toh ye event bhejte hain — ring turant band ho
export const ORDERS_CHANGED_EVENT = "restroos:orders-changed";

// Har dashboard page pe — naya order aaye toh ring (jab tak accept/cancel na ho)
export function OrderAlerts() {
  const pathname = usePathname();
  const [pendingIds, setPendingIds] = useState<string[]>([]);
  // Naye order ka popup — details aur UPI confirm ki permission
  const [pendingOrders, setPendingOrders] = useState<PendingOrder[]>([]);
  const [canConfirm, setCanConfirm] = useState(false);
  // Customer ne QR se Waiter / Paani / Bill maanga
  const [calls, setCalls] = useState<TableCallAlert[]>([]);
  // Billiard: QR payment / approval wala game — jab tak accept na ho, ghanti lagatar
  const [gameAlerts, setGameAlerts] = useState<string[]>([]);
  // Billiard: QR se shuru hue game — naya dikhe toh ek baar ghanti (pehli load pe jo pehle se the, unpe nahi)
  const seenStarts = useRef<Set<string> | null>(null);
  const [newStart, setNewStart] = useState(0);
  const [pushOn, setPushOn] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [canPush, setCanPush] = useState(false);
  // Ghanti — naye orders aur khuli table calls dono pe
  const { soundOn, enableSound, disableSound, ringOnce } = useOrderAlert([...pendingIds, ...calls.map((c) => c.id), ...gameAlerts]);
  // Naya order / table call bolkar — kitchen ke liye
  const [loaded, setLoaded] = useState(false);
  const voice = useVoiceAlerts(pendingOrders.filter((o) => o.status === "NEW"), calls, loaded);
  // Connection health — ye poll har dashboard page pe chalta hai, isliye yahi "heartbeat" hai
  const [lastOkAt, setLastOkAt] = useState(() => Date.now());
  const [failing, setFailing] = useState(false);
  const [online, setOnline] = useState(true);
  const [loggedOut, setLoggedOut] = useState(false);
  const [, setClock] = useState(0);

  const fetchPending = useCallback(async () => {
    try {
      const res = await fetch("/billiard/api/orders/pending");
      if (res.status === 401) {
        setLoggedOut(true);
        return;
      }
      if (res.status >= 500) throw new Error("server");
      const data = await res.json();
      setFailing(false);
      setLastOkAt(Date.now());
      if (data.success) {
        setPendingIds(data.data);
        setPendingOrders(data.orders || []);
        setCanConfirm(!!data.canConfirm);
        setCalls(data.calls || []);
        setGameAlerts(data.gameAlerts || []);
        const starts: string[] = data.gameStarts || [];
        if (seenStarts.current === null) seenStarts.current = new Set(starts);
        else if (starts.some((id) => !seenStarts.current!.has(id))) {
          starts.forEach((id) => seenStarts.current!.add(id));
          setNewStart((n) => n + 1);
        }
        setLoaded(true);
        // Sidebar ke "Live Orders" badge ke liye ginti (alag request nahi)
        window.dispatchEvent(new CustomEvent("restroos:pending", { detail: data.data.length }));
      }
    } catch {
      setFailing(true);
    }
  }, []);

  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    // "X sec pehle" wala text chalta rahe
    const t = setInterval(() => setClock((c) => c + 1), 5000);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
      clearInterval(t);
    };
  }, []);

  // Chhupe tab mein bhi chalta hai (dheere) — naye order ki ring na chhoote
  usePolling(fetchPending, 5000, { hiddenMs: 15000 });

  // QR se naya game — ek baar ghanti
  useEffect(() => {
    if (newStart > 0) ringOnce();
  }, [newStart, ringOnce]);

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
        else toast.error(result.error);
      }
    } catch {
      toast.error("Could not enable notifications. Please try again.");
    } finally {
      setPushBusy(false);
    }
  };

  const onOrdersPage = pathname === "/dashboard/orders" || pathname === "/dashboard/kot";
  const onGamesPage = pathname === "/dashboard/games";
  const staleSec = Math.round((Date.now() - lastOkAt) / 1000);
  const staleText = staleSec < 90 ? `${staleSec}s` : `${Math.round(staleSec / 60)} min`;

  return (
    <>
    {loggedOut ? (
      <div role="alert" className="fixed top-0 inset-x-0 z-[60] bg-red-600 text-white text-sm text-center px-4 py-2">
        You have been logged out (password changed or access removed).{" "}
        <a href="/billiard/login" className="underline font-semibold">Log in again</a>
      </div>
    ) : (!online || failing) && (
      <div role="alert" className="fixed top-0 inset-x-0 z-[60] bg-amber-500 text-black text-sm text-center px-4 py-2 font-medium">
        {!online ? "No internet connection" : "Can't reach the server"} — orders last updated {staleText} ago. Retrying…
      </div>
    )}
    <NewOrderPopups orders={pendingOrders} calls={calls} canConfirm={canConfirm} onChanged={fetchPending} />
    {/* New Order page pe neeche cart bar hai — uske upar rakho */}
    <div className={`fixed right-4 z-30 flex flex-col items-end gap-2 ${pathname === "/dashboard/orders/new" ? "bottom-24 lg:bottom-4" : "bottom-4"}`}>
      {pendingIds.length > 0 && !onOrdersPage && (
        <Link
          href="/dashboard/orders"
          className="px-4 py-3 bg-red-600 text-white font-bold rounded-xl shadow-lg animate-pulse text-sm sm:text-base"
        >
          <Bell className="w-4 h-4" aria-hidden="true" /> {pendingIds.length} order{pendingIds.length > 1 ? "s" : ""}<span className="hidden sm:inline"> need attention</span> — view →
        </Link>
      )}
      {/* Ghanti game ki wajah se baj rahi ho toh doosre page pe bhi pata chale kahan jaana hai */}
      {gameAlerts.length > 0 && !onGamesPage && (
        <Link href="/dashboard/games" className="px-4 py-3 bg-amber-500 text-black font-bold rounded-xl shadow-lg animate-pulse text-sm sm:text-base">
          <Bell className="w-4 h-4 inline" aria-hidden="true" /> {gameAlerts.length} game request{gameAlerts.length > 1 ? "s" : ""} — view →
        </Link>
      )}
      <div className="flex gap-2">
        {/* Kitchen ko gaye orders (NEW) — Bluetooth printer pe KOT apne aap */}
        <PrinterControl newOrderIds={pendingOrders.filter((o) => o.status === "NEW").map((o) => o.id)} loaded={loaded} />
        {canPush && (
          <button
            onClick={togglePush}
            disabled={pushBusy}
            aria-label={pushOn ? "Phone alert on" : "Phone alert off"}
            title={pushOn ? "Phone alert ON" : "Phone alert OFF"}
            className={`w-11 h-11 sm:w-auto sm:h-auto sm:px-3 sm:py-2 rounded-full sm:rounded-lg text-base sm:text-xs font-medium shadow border transition ${
              pushOn ? "bg-white text-green-700" : "bg-white text-gray-600"
            }`}
          >
            {/* Phone pe sirf icon — content ke upar bada button na aaye */}
            {pushBusy ? "..." : <><Smartphone className="w-4 h-4" aria-hidden="true" /> <span className="hidden sm:inline">{pushOn ? " Phone alert ON" : " Phone alert OFF"}</span></>}
          </button>
        )}
        {voice.supported && (
          <button
            onClick={voice.cycle}
            aria-label={`Voice alerts: ${voice.mode === "off" ? "off" : voice.mode === "hi" ? "Hindi" : "English"} — tap to change`}
            title="Speak new orders aloud (Off → Hindi → English)"
            className={`w-11 h-11 sm:w-auto sm:h-auto sm:px-3 sm:py-2 rounded-full sm:rounded-lg text-base sm:text-xs font-medium shadow border transition ${
              voice.mode === "off" ? "bg-white text-gray-600" : "bg-indigo-600 text-white border-indigo-600"
            }`}
          >
            {voice.mode === "off" ? <VolumeX className="w-4 h-4" aria-hidden="true" /> : <Volume2 className="w-4 h-4" aria-hidden="true" />}
            <span className="hidden sm:inline"> Voice {voice.mode === "off" ? "OFF" : voice.mode === "hi" ? "हिंदी" : "English"}</span>
          </button>
        )}
        <button
          onClick={soundOn ? disableSound : enableSound}
          aria-label={soundOn ? "Sound on" : "Sound off — tap to enable"}
          title={soundOn ? "Sound ON" : "Sound OFF — click to enable"}
          className={`w-11 h-11 sm:w-auto sm:h-auto sm:px-3 sm:py-2 rounded-full sm:rounded-lg text-base sm:text-xs font-medium shadow transition ${
            soundOn ? "bg-green-600 text-white" : "bg-red-600 text-white animate-pulse"
          }`}
        >
          {soundOn ? <><Bell className="w-4 h-4" aria-hidden="true" /> <span className="hidden sm:inline"> Sound ON</span></> : <><BellOff className="w-4 h-4" aria-hidden="true" /> <span className="hidden sm:inline"> Sound OFF — click to enable</span></>}
        </button>
      </div>
    </div>
    </>
  );
}
