"use client";

import { useState, useRef, useEffect } from "react";
import { toast } from "sonner";
import { ORDERS_CHANGED_EVENT } from "../order-alerts";
import { usePolling } from "@/lib/use-polling";
import { PageSkeleton } from "../page-skeleton";
import { peekCache, putCache } from "@/lib/page-cache";
import { usePendingPatches } from "@/lib/optimistic";
import { RoundBadge, EarlierItems } from "@/components/order-round";
import { KitchenTimer, isLate, useNow } from "@/components/kitchen-timer";
import { Armchair, ChefHat, CircleCheck, CookingPot, PartyPopper, Printer, StickyNote, TriangleAlert } from "lucide-react";
import { printKot, printerName } from "@/lib/bt-printer";
import { stationLabel } from "@/lib/kitchen-stations";

// Is device pe kaunsa station dikhe — "" = sab ("All"), warna station ka naam ("Kitchen" ke liye "-")
const STATION_KEY = "kot-station";
const ALL = "*";

export default function KOTPage() {
  const [orders, setOrders] = useState<any[]>(() => peekCache<any[]>("kot") ?? []);
  const [loading, setLoading] = useState(() => !peekCache("kot"));
  // Button dabate hi card badle (server ka intezaar nahi)
  const pendingPatches = usePendingPatches<any>();
  // Last list ka version — server "unchanged" bole toh kuch update nahi
  const versionRef = useRef("");
  // Kitchen der alert — itne minute ke baad card laal (Settings se)
  const [alertMinutes, setAlertMinutes] = useState(15);
  const now = useNow();
  // Station screen — tandoor wale ko sirf tandoor ki dishes
  const [station, setStation] = useState(ALL);
  useEffect(() => {
    try {
      const saved = localStorage.getItem(STATION_KEY);
      if (saved !== null) setStation(saved);
    } catch {}
  }, []);
  const chooseStation = (s: string) => {
    setStation(s);
    try {
      localStorage.setItem(STATION_KEY, s);
    } catch {}
  };

  const fetchOrders = async () => {
    try {
      const res = await fetch(`/api/orders?today=true&v=${encodeURIComponent(versionRef.current)}`);
      const data = await res.json();
      if (typeof data.alertMinutes === "number") setAlertMinutes(data.alertMinutes);
      if (data.success && !data.unchanged) {
        versionRef.current = data.version || "";
        // Sirf active orders dikhao (NEW, ACCEPTED, PREPARING)
        const active = data.data.filter((o: any) =>
          ["NEW", "ACCEPTED", "PREPARING"].includes(o.status)
        );
        setOrders(pendingPatches.apply(active));
        putCache("kot", active);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  // Har 5 sec — tab chhupa ho toh band
  usePolling(fetchOrders, 5000);

  // Card turant badle / hate (Ready) — server peeche se; galti pe card wapas. Doosre card ke button chalte rahein
  const updateStatus = async (orderId: string, status: string) => {
    if (pendingPatches.isPending(orderId)) return;
    pendingPatches.begin(orderId, status === "READY" ? null : { status });
    setOrders((prev) => pendingPatches.apply(prev));
    try {
      const res = await fetch("/api/orders", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId, status }),
      });
      const data = await res.json();
      if (!data.success) toast.error(data.error || "Could not update the order");
      window.dispatchEvent(new Event(ORDERS_CHANGED_EVENT));
    } catch {
      toast.error("Network problem — please try again");
    } finally {
      pendingPatches.end(orderId);
      versionRef.current = "";
      fetchOrders();
    }
  };


  if (loading) return <PageSkeleton />;

  // Menu mein jo stations hain (aaj ke orders se) — ek bhi na ho toh filter dikhta hi nahi
  const stations = Array.from(new Set(orders.flatMap((o: any) => o.items.map((i: any) => i.station ?? "")))).sort() as string[];
  const hasStations = stations.some((x) => x);
  const mine = (o: any) => (station === ALL || !hasStations ? o.items : o.items.filter((i: any) => (i.station ?? "") === station));
  const shown = orders.filter((o: any) => mine(o).length > 0);

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between mb-6 gap-2">
        <div>
          <h1 className="text-2xl font-bold text-gray-900"><CookingPot className="w-4 h-4" aria-hidden="true" /> Kitchen Orders (KOT)</h1>
          <p className="text-gray-500 text-sm">{shown.length} active orders{station !== ALL && hasStations ? ` at ${stationLabel(station)}` : ""} • Auto-refreshes</p>
        </div>
      </div>

      {/* Station — har station ka apna screen (menu mein category ka station) */}
      {hasStations && (
        <div role="tablist" aria-label="Kitchen station" className="flex flex-wrap gap-2 mb-4">
          {[ALL, ...stations].map((s) => (
            <button key={s} role="tab" aria-selected={station === s} onClick={() => chooseStation(s)}
              className={`h-10 px-4 rounded-lg border text-sm font-semibold ${station === s ? "bg-gray-900 border-gray-900 text-white" : "bg-white hover:bg-gray-50"}`}>
              {s === ALL ? "All" : stationLabel(s)}
            </button>
          ))}
        </div>
      )}

      {shown.length === 0 ? (
        <div className="bg-white rounded-xl border p-10 text-center">
          <p className="text-4xl mb-3"><ChefHat className="w-10 h-10 mx-auto text-gray-300" strokeWidth={1.5} aria-hidden="true" /> </p>
          <p className="text-gray-500">No active orders for kitchen</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {shown.map((order) => (
            <div key={order.id} className={`rounded-xl border-2 p-4 ${
              isLate(order.status, order.createdAt, alertMinutes, now) ? "bg-red-50 border-red-500" :
              order.status === "NEW" ? "bg-blue-50 border-blue-300 animate-pulse" :
              order.status === "ACCEPTED" ? "bg-indigo-50 border-indigo-300" :
              "bg-yellow-50 border-yellow-300"
            }`}>
              <div className="flex flex-wrap items-center justify-between mb-3 gap-2">
                <div>
                  <span className="font-bold text-xl">KOT #{order.kotNumber ?? order.orderNumber}</span>
                  <span className="ml-2 text-sm bg-white px-2 py-0.5 rounded font-medium">
                    <Armchair className="w-4 h-4" aria-hidden="true" /> {order.tableLabel}
                  </span>
                </div>
                <KitchenTimer createdAt={order.createdAt} late={isLate(order.status, order.createdAt, alertMinutes, now)} now={now} />
              </div>

              <RoundBadge round={order.roundNumber ?? 1} table={order.tableLabel} />

              {/* Items — BIG for kitchen */}
              <div className="bg-white rounded-lg p-3 mb-3">
                {order.roundNumber > 1 && <p className="text-[11px] font-bold uppercase tracking-wide text-orange-700 mb-1.5">New in this round</p>}
                {mine(order).map((item: any, i: number) => (
                  <div key={i} className="mb-2 last:mb-0 pb-2 last:pb-0 border-b last:border-0">
                    <p className="font-bold text-base">
                      {item.quantity} × {item.name}
                      {item.variant && <span className="font-normal text-gray-500"> ({item.variant})</span>}
                    </p>
                    {item.parts && <p className="text-sm font-semibold text-orange-700 ml-4">Combo: {item.parts}</p>}
                    {item.addons.length > 0 && (
                      <p className="text-sm text-blue-600 ml-4">+ {item.addons.join(", ")}</p>
                    )}
                    {item.instruction && (
                      <p className="text-sm text-red-500 font-medium ml-4"><TriangleAlert className="w-4 h-4" aria-hidden="true" /> {item.instruction}</p>
                    )}
                    {station === ALL && hasStations && <p className="text-xs font-semibold text-gray-500 ml-4">{stationLabel(item.station ?? "")}</p>}
                  </div>
                ))}
                {/* Isi order ki baaki dishes doosre station pe */}
                {station !== ALL && hasStations && order.items.length > mine(order).length && (
                  <p className="text-xs text-gray-500 mt-1">+ {order.items.length - mine(order).length} item(s) at other stations</p>
                )}
              </div>

              {order.roundNumber > 1 && <EarlierItems items={order.earlierItems ?? []} />}

              {order.specialInstruction && (
                <p className="text-sm text-red-600 font-medium mb-3">
                  <StickyNote className="w-4 h-4" aria-hidden="true" /> {order.specialInstruction}
                </p>
              )}

              {/* Actions */}
              <div className="flex gap-2">
                <a
                  href={`/print/kot/${order.id}${station !== ALL && hasStations ? `?station=${encodeURIComponent(station || "-")}` : ""}`}
                  onClick={(e) => {
                        if (printerName()) {
                          e.preventDefault();
                          printKot(order.id, true, station !== ALL && hasStations ? station : undefined);
                        }
                      }}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Print KOT"
                  className="px-4 py-2.5 bg-white border border-gray-300 rounded-lg font-medium text-sm flex items-center"
                >
                  <Printer className="w-4 h-4" aria-hidden="true" />
                </a>
                {order.status === "NEW" && (
                  <button onClick={() => updateStatus(order.id, "ACCEPTED")}
                    className="flex-1 py-2.5 bg-indigo-500 hover:bg-indigo-600 text-white font-bold rounded-lg transition">
                    <CircleCheck className="w-4 h-4" aria-hidden="true" /> Accept
                  </button>
                )}
                {order.status === "ACCEPTED" && (
                  <button onClick={() => updateStatus(order.id, "PREPARING")}
                    className="flex-1 py-2.5 bg-yellow-500 hover:bg-yellow-600 text-white font-bold rounded-lg transition">
                    <CookingPot className="w-4 h-4" aria-hidden="true" /> Start Cooking
                  </button>
                )}
                {order.status === "PREPARING" && (
                  <button onClick={() => updateStatus(order.id, "READY")}
                    className="flex-1 py-2.5 bg-green-500 hover:bg-green-600 text-white font-bold rounded-lg transition">
                    <PartyPopper className="w-4 h-4" aria-hidden="true" /> Ready!
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}