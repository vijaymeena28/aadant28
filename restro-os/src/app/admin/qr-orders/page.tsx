"use client";

import { toast } from "sonner";
import { confirmDialog, promptDialog } from "@/components/dialogs";
import { useCallback, useEffect, useState } from "react";
import { makeQrCard, qrFileName } from "@/lib/qr-card";
import { BUSINESS } from "@/lib/business";
import { Download, Printer, StickyNote, Truck } from "lucide-react";

interface Order {
  id: string;
  orderNumber: number;
  status: string;
  productName: string;
  unitPrice: number;
  quantity: number;
  total: number;
  tables: { tableId: string; label: string; areaName: string; qrUrl: string }[];
  ship: { name: string; phone: string; address: string; city: string; pincode: string };
  trackingInfo: string | null;
  adminNote: string | null;
  paidAt: string | null;
  createdAt: string;
  restaurant: { id: string; name: string; city: string | null } | null;
}

const STATUS: Record<string, { label: string; color: string }> = {
  PENDING_PAYMENT: { label: "Awaiting payment", color: "bg-gray-100 text-gray-600" },
  PAID: { label: "New — paid", color: "bg-blue-100 text-blue-700" },
  IN_PROGRESS: { label: "Printing", color: "bg-amber-100 text-amber-700" },
  SHIPPED: { label: "Shipped", color: "bg-indigo-100 text-indigo-700" },
  COMPLETED: { label: "Delivered", color: "bg-emerald-100 text-emerald-700" },
  CLOSED: { label: "Closed", color: "bg-gray-100 text-gray-600" },
  CANCELLED: { label: "Cancelled", color: "bg-red-100 text-red-700" },
};

// Agla kadam — button text
const ACTIONS: Record<string, { to: string; label: string; style: string }[]> = {
  PAID: [{ to: "IN_PROGRESS", label: "Start printing", style: "bg-[#1E6FD9] text-white" }],
  IN_PROGRESS: [
    { to: "SHIPPED", label: "Mark shipped", style: "bg-[#1E6FD9] text-white" },
    { to: "COMPLETED", label: "Mark delivered", style: "bg-emerald-600 text-white" },
  ],
  SHIPPED: [{ to: "COMPLETED", label: "Mark delivered", style: "bg-emerald-600 text-white" }],
  COMPLETED: [{ to: "CLOSED", label: "Close order", style: "bg-gray-800 text-white" }],
};

const FILTERS = [
  { key: "OPEN", label: "To handle" },
  { key: "COMPLETED", label: "Delivered" },
  { key: "CLOSED", label: "Closed" },
  { key: "CANCELLED", label: "Cancelled" },
  { key: "ALL", label: "All" },
];

const fmt = (d: string) => new Date(d).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });

export default function AdminQrOrders() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [filter, setFilter] = useState("OPEN");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");

  const load = useCallback(async () => {
    try {
      const j = await (await fetch("/api/admin/qr-orders")).json();
      if (j.success) setOrders(j.data);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const shown = orders.filter((o) =>
    filter === "ALL"
      ? o.status !== "PENDING_PAYMENT"
      : filter === "OPEN"
      ? ["PAID", "IN_PROGRESS", "SHIPPED"].includes(o.status)
      : o.status === filter
  );

  const update = async (o: Order, body: object, confirmText?: string) => {
    if (confirmText && !(await confirmDialog(confirmText))) return;
    setBusy(o.id);
    try {
      const j = await (
        await fetch("/api/admin/qr-orders", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: o.id, ...body }) })
      ).json();
      if (!j.success) toast.error(j.error);
      else load();
    } finally {
      setBusy("");
    }
  };

  const move = async (o: Order, to: string) => {
    if (to === "SHIPPED") {
      const tracking = await promptDialog("Courier and tracking number (shown to the restaurant)", o.trackingInfo || "");
      if (tracking === null) return;
      return update(o, { status: to, trackingInfo: tracking });
    }
    update(o, { status: to });
  };

  // Saare tables ke QR cards bana ke ek page pe print
  const cardsFor = async (o: Order) => {
    const j = await (await fetch(`/api/admin/qr-orders?id=${o.id}&cards=1`)).json();
    if (!j.success) throw new Error(j.error);
    const restaurantName: string = j.data.restaurantName;
    return Promise.all(
      (j.data.cards as { label: string; areaName: string; qrImage: string }[]).map(async (c) => ({
        name: qrFileName(restaurantName, c.areaName, c.label),
        src: await makeQrCard({ qrImage: c.qrImage, restaurantName, areaName: c.areaName, tableLabel: c.label, brand: BUSINESS.brand }),
      }))
    );
  };

  const printCards = async (o: Order) => {
    setBusy(o.id);
    try {
      const cards = await cardsFor(o);
      const w = window.open("", "_blank");
      if (!w) return;
      w.document.write(
        `<html><head><title>QR order #${o.orderNumber}</title><style>@page{margin:8mm}body{margin:0;font-family:Arial}.g{display:flex;flex-wrap:wrap;gap:6mm;justify-content:center}img{width:90mm;height:auto;break-inside:avoid}</style></head><body><div class="g">${cards
          .map((c) => `<img src="${c.src}">`)
          .join("")}</div><script>window.onload=()=>setTimeout(()=>window.print(),300)<\/script></body></html>`
      );
      w.document.close();
    } catch {
      toast.error("Could not create the QR cards");
    } finally {
      setBusy("");
    }
  };

  const downloadCards = async (o: Order) => {
    setBusy(o.id);
    try {
      const cards = await cardsFor(o);
      for (const c of cards) {
        const a = document.createElement("a");
        a.href = c.src;
        a.download = c.name;
        a.click();
        await new Promise((r) => setTimeout(r, 250));
      }
    } catch {
      toast.error("Could not create the QR cards");
    } finally {
      setBusy("");
    }
  };

  if (loading) return <p className="text-gray-500 py-20 text-center">Loading QR orders...</p>;

  return (
    <div>
      <h1 className="text-2xl font-bold text-gray-900 mb-4">QR Orders</h1>
      <div className="flex flex-wrap gap-2 mb-5">
        {FILTERS.map((f) => (
          <button
            key={f.key}
            onClick={() => setFilter(f.key)}
            className={`px-3 py-1.5 rounded-lg text-sm font-medium ${filter === f.key ? "bg-[#1E6FD9] text-white" : "bg-white border text-gray-600"}`}
          >
            {f.label}
            {f.key === "OPEN" && ` (${orders.filter((o) => ["PAID", "IN_PROGRESS", "SHIPPED"].includes(o.status)).length})`}
          </button>
        ))}
      </div>

      {shown.length === 0 ? (
        <div className="bg-white rounded-xl border p-10 text-center text-gray-500">No orders here.</div>
      ) : (
        <div className="space-y-4">
          {shown.map((o) => (
            <div key={o.id} className="bg-white rounded-xl border p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-lg font-bold text-gray-900">
                    #{o.orderNumber} · {o.restaurant?.name ?? "Unknown restaurant"}
                  </p>
                  <p className="text-sm text-gray-600">
                    {o.quantity} × {o.productName} (₹{o.unitPrice}) = <b>₹{o.total}</b>
                    {o.paidAt && <span className="text-gray-400"> · paid {fmt(o.paidAt)}</span>}
                  </p>
                </div>
                <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${STATUS[o.status]?.color}`}>{STATUS[o.status]?.label || o.status}</span>
              </div>

              <div className="grid md:grid-cols-2 gap-4 mt-4">
                <div className="text-sm">
                  <p className="text-xs font-semibold text-gray-500 uppercase mb-1">Tables ({o.tables.length})</p>
                  <div className="flex flex-wrap gap-1.5">
                    {o.tables.map((t) => (
                      <span key={t.tableId} className="bg-[#E8F3FE] text-[#1558B0] rounded-md px-2 py-0.5 text-xs">
                        {t.areaName} · {t.label}
                      </span>
                    ))}
                  </div>
                </div>
                <div className="text-sm">
                  <p className="text-xs font-semibold text-gray-500 uppercase mb-1">Deliver to</p>
                  <p className="text-gray-900">{o.ship.name} · {o.ship.phone}</p>
                  <p className="text-gray-600">{o.ship.address}, {o.ship.city} {o.ship.pincode}</p>
                </div>
              </div>

              {o.trackingInfo && <p className="text-sm text-[#1558B0] mt-3"><Truck className="w-4 h-4" aria-hidden="true" /> {o.trackingInfo}</p>}
              {o.adminNote && <p className="text-sm text-gray-500 mt-1"><StickyNote className="w-4 h-4" aria-hidden="true" /> {o.adminNote}</p>}

              <div className="flex flex-wrap gap-2 mt-4 pt-4 border-t">
                <button onClick={() => printCards(o)} disabled={busy === o.id} className="px-3 py-2 rounded-lg text-sm font-medium bg-[#E8F3FE] text-[#1558B0]">
                  <Printer className="w-4 h-4" aria-hidden="true" /> Print QR cards
                </button>
                <button onClick={() => downloadCards(o)} disabled={busy === o.id} className="px-3 py-2 rounded-lg text-sm font-medium bg-[#E8F3FE] text-[#1558B0]">
                  <Download className="w-4 h-4" aria-hidden="true" /> Download cards
                </button>
                {(ACTIONS[o.status] || []).map((a) => (
                  <button key={a.to} onClick={() => move(o, a.to)} disabled={busy === o.id} className={`px-3 py-2 rounded-lg text-sm font-semibold ${a.style}`}>
                    {a.label}
                  </button>
                ))}
                <button
                  onClick={async () => {
                    const note = await promptDialog("Internal note", o.adminNote || "");
                    if (note !== null) update(o, { adminNote: note });
                  }}
                  disabled={busy === o.id}
                  className="px-3 py-2 rounded-lg text-sm text-gray-600 bg-gray-100"
                >
                  <StickyNote className="w-4 h-4" aria-hidden="true" /> Note
                </button>
                {["PAID", "IN_PROGRESS", "PENDING_PAYMENT"].includes(o.status) && (
                  <button
                    onClick={() => update(o, { status: "CANCELLED" }, `Cancel order #${o.orderNumber}? Refund the payment from the Razorpay dashboard if needed.`)}
                    disabled={busy === o.id}
                    className="px-3 py-2 rounded-lg text-sm text-red-600 bg-red-50"
                  >
                    Cancel
                  </button>
                )}
              </div>
              <p className="text-xs text-gray-400 mt-2">Ordered {fmt(o.createdAt)}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
