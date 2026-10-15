"use client";

import { toast } from "sonner";
import { confirmDialog } from "@/components/dialogs";
import { useState, useRef } from "react";
import Link from "next/link";
import { canAccess } from "@/lib/permissions";
import { ORDERS_CHANGED_EVENT } from "../order-alerts";
import { RoundBadge, EarlierItems } from "@/components/order-round";
import { KitchenTimer, isLate, useNow } from "@/components/kitchen-timer";
import { usePolling } from "@/lib/use-polling";
import { PageSkeleton } from "../page-skeleton";
import { peekCache, putCache } from "@/lib/page-cache";
import { usePendingPatches } from "@/lib/optimistic";
import { Armchair, Ban, BellRing, Check, CheckCheck, CircleCheck, CookingPot, CreditCard, Inbox, Printer, RefreshCw, Sparkles, StickyNote, UserRound, X, type LucideIcon } from "lucide-react";
import { printKot, printerName } from "@/lib/bt-printer";

interface OrderItem {
  name: string;
  variant: string | null;
  quantity: number;
  price: number;
  instruction: string | null;
  addons: string[];
  parts?: string | null;
}

interface PendingPayment {
  orderId: string;
  orderNumber: number;
  tableLabel: string;
  customerName: string | null;
  customerPhone: string | null;
  amount: number;
  items: { name: string; variant: string | null; quantity: number }[];
}

interface Order {
  id: string;
  orderNumber: number;
  status: string;
  tableLabel: string;
  customerName: string | null;
  total: number;
  createdAt: string;
  specialInstruction: string | null;
  items: OrderItem[];
  paymentMode: string;
  paidOnline: boolean;
  roundNumber: number;
  earlierItems: { name: string; quantity: number }[];
  tier?: string | null;
}


const STATUS_CONFIG: Record<string, { label: string; icon: LucideIcon; color: string; bg: string; next: string | null; nextLabel: string; nextIcon?: LucideIcon }> = {
  NEW: { label: "New", icon: Sparkles, color: "text-blue-700", bg: "bg-blue-50 border-blue-200", next: "ACCEPTED", nextLabel: "Accept Order", nextIcon: Check },
  ACCEPTED: { label: "Accepted", icon: CircleCheck, color: "text-indigo-700", bg: "bg-indigo-50 border-indigo-200", next: "PREPARING", nextLabel: "Start Preparing", nextIcon: CookingPot },
  PREPARING: { label: "Preparing", icon: CookingPot, color: "text-yellow-700", bg: "bg-yellow-50 border-yellow-200", next: "READY", nextLabel: "Mark Ready", nextIcon: BellRing },
  READY: { label: "Ready", icon: BellRing, color: "text-green-700", bg: "bg-green-50 border-green-200", next: "COMPLETED", nextLabel: "Complete", nextIcon: CheckCheck },
  COMPLETED: { label: "Done", icon: CheckCheck, color: "text-gray-500", bg: "bg-gray-50 border-gray-200", next: null, nextLabel: "" },
  CANCELLED: { label: "Cancelled", icon: Ban, color: "text-red-600", bg: "bg-red-50 border-red-200 opacity-70", next: null, nextLabel: "" },
};

export default function LiveOrdersPage() {
  const [orders, setOrders] = useState<Order[]>(() => peekCache<Order[]>("orders") ?? []);
  const [loading, setLoading] = useState(() => !peekCache("orders"));
  const [filter, setFilter] = useState("ACTIVE");
  const [verifications, setVerifications] = useState<PendingPayment[]>([]);
  const [canConfirm, setCanConfirm] = useState(false);
  // Last list ka version — server "unchanged" bole toh orders dobara set nahi
  const versionRef = useRef("");
  // Kitchen/waiter UPI verify nahi kar sakte — unke phone payments API har 5 sec na maarein
  const canConfirmRef = useRef<boolean | null>(null);
  const [role, setRole] = useState<string | null>(null);
  // Kitchen der alert ki seema (Settings se) aur chalti ghadi
  const [alertMinutes, setAlertMinutes] = useState(15);
  const now = useNow();
  const [search, setSearch] = useState("");
  const [tableFilter, setTableFilter] = useState("ALL");
  const pendingPatches = usePendingPatches<Order>();

  const fetchOrders = async () => {
    try {
      const [res, payRes] = await Promise.all([
        fetch(`/billiard/api/orders?today=true&v=${encodeURIComponent(versionRef.current)}`),
        canConfirmRef.current === false ? null : fetch("/billiard/api/payments"),
      ]);
      const data = await res.json();
      if (data.role) setRole(data.role);
      if (typeof data.alertMinutes === "number") setAlertMinutes(data.alertMinutes);
      if (data.success && !data.unchanged) {
        versionRef.current = data.version || "";
        setOrders(pendingPatches.apply(data.data));
        putCache("orders", data.data);
      }
      const pay = payRes ? await payRes.json() : null;
      if (pay?.success) {
        setVerifications(pay.data.payments);
        setCanConfirm(pay.data.canConfirm);
        canConfirmRef.current = pay.data.canConfirm;
      }
    } catch (err) {
      console.error("Fetch error:", err);
    } finally {
      setLoading(false);
    }
  };

  // Auto-refresh har 5 seconds — tab chhupa ho toh band
  usePolling(fetchOrders, 5000);

  // Screen turant badle — server peeche se; galti pe asli haalat wapas
  const updateStatus = async (orderId: string, status: string) => {
    pendingPatches.begin(orderId, { status } as Partial<Order>);
    setOrders((prev) => pendingPatches.apply(prev));
    try {
      const res = await fetch("/billiard/api/orders", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId, status }),
      });
      const data = await res.json();
      window.dispatchEvent(new Event(ORDERS_CHANGED_EVENT));
      if (!data.success) toast.error(data.error || "Could not update the order");
    } catch {
      toast.error("Network problem — please try again");
    } finally {
      pendingPatches.end(orderId);
      versionRef.current = "";
      fetchOrders();
    }
  };

  const cancelOrder = async (order: Order) => {
    const msg = order.paidOnline
      ? `Order #${order.orderNumber} was PAID ONLINE (₹${order.total.toFixed(0)}). Cancel it? You will need to refund the customer yourself.`
      : "Cancel this order?";
    if (!(await confirmDialog(msg))) return;
    updateStatus(order.id, "CANCELLED");
  };

  // UPI: owner ne apne UPI app/bank mein paisa dekha ya nahi
  const confirmPayment = async (p: PendingPayment, received: boolean) => {
    const msg = received
      ? `Confirm you received ₹${p.amount.toFixed(0)} for Table ${p.tableLabel}? The order will go to the kitchen.`
      : `Payment of ₹${p.amount.toFixed(0)} not received? The order will be cancelled.`;
    if (!(await confirmDialog(msg))) return;
    try {
      const res = await fetch("/billiard/api/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId: p.orderId, received }),
      });
      const data = await res.json();
      window.dispatchEvent(new Event(ORDERS_CHANGED_EVENT));
      if (!data.success) toast.error(data.error);
      fetchOrders();
    } catch {
      toast.error("Failed to update");
    }
  };

  const timeAgo = (date: string) => {
    const diff = Math.floor((Date.now() - new Date(date).getTime()) / 1000);
    if (diff < 60) return "Just now";
    if (diff < 3600) return `${Math.floor(diff / 60)} min ago`;
    return `${Math.floor(diff / 3600)} hr ago`;
  };

  // Filter orders
  const activeStatuses = ["NEW", "ACCEPTED", "PREPARING", "READY"];
  const q = search.trim().toLowerCase().replace(/^#/, "");
  const tableLabels = Array.from(new Set(orders.map((o) => o.tableLabel))).sort((a, b) =>
    a.localeCompare(b, undefined, { numeric: true })
  );
  const filteredOrders = (filter === "ACTIVE"
    ? orders.filter((o) => activeStatuses.includes(o.status))
    : orders.filter((o) => o.status === filter)
  ).filter(
    (o) =>
      (tableFilter === "ALL" || o.tableLabel === tableFilter) &&
      (!q ||
        String(o.orderNumber) === q ||
        o.tableLabel.toLowerCase().includes(q) ||
        (o.customerName || "").toLowerCase().includes(q) ||
        o.items.some((i) => i.name.toLowerCase().includes(q)))
  );
  const canCancel = canAccess(role, "billing");
  const canTakeOrder = canAccess(role, "takeorder");

  const newCount = orders.filter((o) => o.status === "NEW").length;
  const activeCount = orders.filter((o) => activeStatuses.includes(o.status)).length;

  if (loading) return <PageSkeleton />;

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between mb-6 gap-2">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Live Orders</h1>
          <p className="text-gray-500 text-sm">
            {activeCount} active • {newCount} new • Auto-refreshes every 5s
          </p>
        </div>
        <div className="flex gap-2">
          <button onClick={fetchOrders} className="px-4 py-2 bg-gray-100 hover:bg-gray-200 rounded-lg text-sm font-medium transition">
            <RefreshCw className="w-4 h-4" aria-hidden="true" /> Refresh
          </button>
          {canTakeOrder && (
            <Link href="/dashboard/orders/new" className="px-4 py-2 bg-[#1E6FD9] hover:bg-[#1558B0] text-white rounded-lg text-sm font-semibold transition">
              + New Order
            </Link>
          )}
        </div>
      </div>

      {/* UPI payments to verify */}
      {verifications.length > 0 && (
        <div className="bg-amber-50 border-2 border-amber-300 rounded-xl p-4 mb-6">
          <h2 className="font-bold text-amber-900 mb-1"><CreditCard className="w-4 h-4" aria-hidden="true" /> UPI payments to verify ({verifications.length})</h2>
          <p className="text-xs text-amber-800 mb-3">
            Check your UPI app or bank for the amount below. Confirm only after you see the money.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {verifications.map((p) => (
              <div key={p.orderId} className="bg-white rounded-lg border p-3">
                <div className="flex flex-wrap justify-between items-center mb-1 gap-2">
                  <span className="font-bold">#{p.orderNumber} • <Armchair className="w-4 h-4" aria-hidden="true" /> {p.tableLabel}</span>
                  <span className="font-bold text-lg">₹{p.amount.toFixed(2)}</span>
                </div>
                {p.customerName && (
                  <p className="text-sm text-gray-600"><UserRound className="w-4 h-4" aria-hidden="true" /> {p.customerName} {p.customerPhone && `• ${p.customerPhone}`}</p>
                )}
                <p className="text-xs text-gray-500 mb-3">
                  {p.items.map((i) => `${i.quantity}× ${i.name}`).join(", ")}
                </p>
                {canConfirm ? (
                  <div className="flex gap-2">
                    <button onClick={() => confirmPayment(p, true)}
                      className="flex-1 py-2 bg-green-500 hover:bg-green-600 text-white font-semibold rounded-lg text-sm transition">
                      <Check className="w-4 h-4" aria-hidden="true" /> Payment Received
                    </button>
                    <button onClick={() => confirmPayment(p, false)}
                      className="px-3 py-2 bg-red-100 hover:bg-red-200 text-red-600 rounded-lg text-sm transition">
                      <X className="w-4 h-4" aria-hidden="true" /> Not Received
                    </button>
                  </div>
                ) : (
                  <p className="text-xs text-amber-700">Ask the cashier or manager to verify this payment.</p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Search + table */}
      <div className="flex gap-2 mb-3">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search order #, table, customer or dish…"
          className="flex-1 min-w-0 border border-gray-300 rounded-lg px-3 h-10 text-sm bg-white"
        />
        <select
          value={tableFilter}
          onChange={(e) => setTableFilter(e.target.value)}
          aria-label="Filter by table"
          className="border border-gray-300 rounded-lg px-2 h-10 text-sm bg-white"
        >
          <option value="ALL">All tables</option>
          {tableLabels.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
      </div>

      {/* Filter Tabs */}
      <div className="flex gap-2 mb-6 overflow-x-auto" style={{ scrollbarWidth: "none" }}>
        {[
          { key: "ACTIVE", label: `Active (${activeCount})` },
          { key: "NEW", label: `New (${newCount})` },
          { key: "ACCEPTED", label: "Accepted" },
          { key: "PREPARING", label: "Preparing" },
          { key: "READY", label: "Ready" },
          { key: "COMPLETED", label: "Completed" },
          { key: "CANCELLED", label: "Cancelled" },
        ].map((tab) => (
          <button key={tab.key} onClick={() => setFilter(tab.key)}
            className={`whitespace-nowrap px-4 py-2 rounded-lg text-sm font-medium transition ${
              filter === tab.key ? "bg-[#1E6FD9] text-white" : "bg-gray-100 text-gray-600 hover:bg-gray-200"
            }`}>
            {tab.label}
          </button>
        ))}
      </div>

      {/* Orders */}
      {filteredOrders.length === 0 ? (
        <div className="bg-white rounded-xl border border-gray-200 p-10 text-center">
          <p className="text-3xl mb-3"><Inbox className="w-10 h-10 mx-auto text-gray-300" strokeWidth={1.5} aria-hidden="true" /> </p>
          <p className="text-gray-500">{q || tableFilter !== "ALL" ? "No orders match your search" : "No orders yet"}</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredOrders.map((order) => {
            const config = STATUS_CONFIG[order.status] || STATUS_CONFIG.NEW;
            return (
              <div key={order.id} className={`rounded-xl border-2 p-4 ${isLate(order.status, order.createdAt, alertMinutes, now) ? "bg-red-50 border-red-400" : config.bg} ${order.status === "NEW" ? "animate-pulse" : ""}`}>
                {/* Header */}
                <div className="flex flex-wrap items-center justify-between mb-3 gap-2">
                  <div>
                    <span className="font-bold text-lg">#{order.orderNumber}</span>
                    <span className="ml-2 text-sm text-gray-500"><Armchair className="w-4 h-4" aria-hidden="true" /> {order.tableLabel}</span>
                  </div>
                  <span className={`inline-flex items-center gap-1 text-sm font-semibold ${config.color}`}><config.icon className="w-4 h-4" aria-hidden="true" />{config.label}</span>
                </div>

                <RoundBadge round={order.roundNumber} table={order.tableLabel} />

                {order.paidOnline && (
                  <p className="text-xs font-semibold text-green-700 bg-green-100 inline-block rounded px-2 py-0.5 mb-2">
                    <Check className="w-4 h-4" aria-hidden="true" /> Paid online
                  </p>
                )}

                {/* Customer */}
                {order.customerName && (
                  <p className="text-sm text-gray-600 mb-2">
                    <UserRound className="w-4 h-4" aria-hidden="true" /> {order.customerName}
                    {order.tier && <span className="ml-2 text-xs font-bold text-amber-800 bg-amber-100 rounded-full px-2 py-0.5">⭐ {order.tier}</span>}
                  </p>
                )}

                {/* Items */}
                <div className="bg-white/70 rounded-lg p-3 mb-3">
                  {order.roundNumber > 1 && <p className="text-[11px] font-bold uppercase tracking-wide text-orange-700 mb-1.5">New in this round</p>}
                  {order.items.map((item, i) => (
                    <div key={i} className="text-sm mb-1.5 last:mb-0">
                      <div className="flex flex-wrap justify-between gap-2">
                        <span>
                          <span className="font-medium">{item.quantity}×</span> {item.name}
                          {item.variant && <span className="text-gray-400"> ({item.variant})</span>}
                        </span>
                        <span className="text-gray-500">₹{item.price}</span>
                      </div>
                      {item.parts && <p className="text-xs text-orange-700 ml-5">Combo: {item.parts}</p>}
                      {item.addons.length > 0 && (
                        <p className="text-xs text-gray-400 ml-5">+ {item.addons.join(", ")}</p>
                      )}
                      {item.instruction && (
                        <p className="text-xs text-[#1E6FD9] ml-5"><StickyNote className="w-4 h-4" aria-hidden="true" /> {item.instruction}</p>
                      )}
                    </div>
                  ))}
                </div>

                {order.roundNumber > 1 && <EarlierItems items={order.earlierItems ?? []} />}

                {order.specialInstruction && (
                  <p className="text-xs text-[#1558B0] mb-2"><StickyNote className="w-4 h-4" aria-hidden="true" /> {order.specialInstruction}</p>
                )}

                {/* Total + Time */}
                <div className="flex flex-wrap items-center justify-between mb-3 gap-2">
                  <span className="font-bold text-lg">₹{order.total.toFixed(0)}</span>
                  {["NEW", "ACCEPTED", "PREPARING"].includes(order.status) ? (
                    <KitchenTimer createdAt={order.createdAt} late={isLate(order.status, order.createdAt, alertMinutes, now)} now={now} />
                  ) : (
                    <span className="text-xs text-gray-400">{timeAgo(order.createdAt)}</span>
                  )}
                </div>

                {/* Action Buttons */}
                <div className="flex gap-2">
                  {config.next && (
                    <button onClick={() => updateStatus(order.id, config.next!)}
                      className="flex-1 py-2 bg-[#1E6FD9] hover:bg-[#1558B0] text-white font-semibold rounded-lg text-sm transition">
                      {config.nextIcon && <config.nextIcon className="w-4 h-4" aria-hidden="true" />} {config.nextLabel}
                    </button>
                  )}
                  {order.status !== "AWAITING_PAYMENT" && order.status !== "CANCELLED" && (
                    <a
                      href={`/billiard/print/kot/${order.id}`}
                      onClick={(e) => {
                        if (printerName()) {
                          e.preventDefault();
                          printKot(order.id);
                        }
                      }}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="Print KOT"
                      title="Print KOT"
                      className="px-3 py-2 bg-gray-100 hover:bg-gray-200 rounded-lg text-sm transition"
                    >
                      <Printer className="w-4 h-4" aria-hidden="true" />
                    </a>
                  )}
                  {canCancel && order.status !== "COMPLETED" && order.status !== "CANCELLED" && (
                    <button onClick={() => cancelOrder(order)} aria-label={`Cancel order ${order.orderNumber}`}
                      className="px-3 py-2 bg-red-100 hover:bg-red-200 text-red-600 rounded-lg text-sm transition">
                      <X className="w-4 h-4" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}