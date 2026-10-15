"use client";

import { toast } from "sonner";
import { useCallback, useEffect, useMemo, useState } from "react";
import Script from "next/script";
import { BUSINESS } from "@/lib/business";
import { PageSkeleton } from "../page-skeleton";
import { MapPin, PartyPopper, Truck } from "lucide-react";

interface Product { id: string; name: string; description: string | null; price: number }
interface TableRow { id: string; label: string; areaName: string }
interface QrOrder {
  id: string;
  orderNumber: number;
  status: string;
  productName: string;
  quantity: number;
  total: number;
  tables: { label: string; areaName: string }[];
  trackingInfo: string | null;
  createdAt: string;
}

type RazorpayCtor = new (options: Record<string, unknown>) => { open: () => void };
const getRazorpay = () => (window as unknown as { Razorpay?: RazorpayCtor }).Razorpay;

const STATUS_LABEL: Record<string, { label: string; color: string }> = {
  PAID: { label: "Order received", color: "bg-blue-100 text-blue-700" },
  IN_PROGRESS: { label: "Printing", color: "bg-amber-100 text-amber-700" },
  SHIPPED: { label: "Shipped", color: "bg-indigo-100 text-indigo-700" },
  COMPLETED: { label: "Delivered", color: "bg-emerald-100 text-emerald-700" },
  CLOSED: { label: "Closed", color: "bg-gray-100 text-gray-600" },
  CANCELLED: { label: "Cancelled", color: "bg-red-100 text-red-700" },
};

const input = "w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#1E6FD9]";

export default function QrOrdersPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [tables, setTables] = useState<TableRow[]>([]);
  const [orders, setOrders] = useState<QrOrder[]>([]);
  const [paymentsAvailable, setPaymentsAvailable] = useState(true);
  const [loading, setLoading] = useState(true);
  const [paying, setPaying] = useState(false);
  const [success, setSuccess] = useState<number | null>(null);

  const [productId, setProductId] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [ship, setShip] = useState({ shipName: "", shipPhone: "", shipAddress: "", shipCity: "", shipPincode: "" });

  const load = useCallback(async () => {
    try {
      const res = await fetch("/billiard/api/qr-orders");
      const data = await res.json();
      if (data.success) {
        const d = data.data;
        setProducts(d.products);
        setTables(d.tables);
        setOrders(d.orders);
        setPaymentsAvailable(d.paymentsAvailable);
        setProductId((p) => p || d.products[0]?.id || "");
        setShip((s) =>
          s.shipAddress
            ? s
            : {
                shipName: d.restaurant?.name || "",
                shipPhone: (d.restaurant?.phone || "").replace(/\D/g, "").slice(-10),
                shipAddress: d.restaurant?.address || "",
                shipCity: d.restaurant?.city || "",
                shipPincode: "",
              }
        );
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const areas = useMemo(() => {
    const map = new Map<string, TableRow[]>();
    for (const t of tables) map.set(t.areaName, [...(map.get(t.areaName) || []), t]);
    return Array.from(map.entries());
  }, [tables]);

  const product = products.find((p) => p.id === productId);
  const total = product ? product.price * selected.size : 0;

  const toggle = (id: string) =>
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const toggleArea = (rows: TableRow[]) =>
    setSelected((s) => {
      const n = new Set(s);
      const all = rows.every((r) => n.has(r.id));
      rows.forEach((r) => (all ? n.delete(r.id) : n.add(r.id)));
      return n;
    });

  const placeOrder = async () => {
    const Razorpay = getRazorpay();
    if (!Razorpay) return toast.error("The payment page is still loading. Please try again in a moment.");
    setPaying(true);
    try {
      const res = await fetch("/billiard/api/qr-orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productId, tableIds: Array.from(selected), ...ship }),
      });
      const data = await res.json();
      if (!data.success) {
        toast.error(data.error);
        setPaying(false);
        return;
      }
      const d = data.data;
      new Razorpay({
        key: d.keyId,
        amount: d.amount,
        currency: d.currency,
        name: BUSINESS.brand,
        description: `QR prints — order #${d.orderNumber}`,
        order_id: d.razorpayOrderId,
        prefill: { name: ship.shipName, contact: ship.shipPhone },
        theme: { color: "#1E6FD9" },
        handler: async (r: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) => {
          try {
            const v = await fetch("/billiard/api/qr-orders", {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                qrOrderId: d.qrOrderId,
                razorpayOrderId: r.razorpay_order_id,
                razorpayPaymentId: r.razorpay_payment_id,
                razorpaySignature: r.razorpay_signature,
              }),
            });
            const vd = await v.json();
            if (vd.success) {
              setSuccess(d.orderNumber);
              setSelected(new Set());
              load();
            } else {
              toast.error(`${vd.error}. If money was deducted, contact us with payment ID ${r.razorpay_payment_id}.`);
            }
          } finally {
            setPaying(false);
          }
        },
        modal: { ondismiss: () => setPaying(false) },
      }).open();
    } catch {
      toast.error("Could not start the payment. Please try again.");
      setPaying(false);
    }
  };

  if (loading) return <PageSkeleton />;

  return (
    <div className="max-w-4xl">
      <Script src="https://checkout.razorpay.com/v1/checkout.js" strategy="afterInteractive" />
      <h1 className="text-2xl font-bold text-gray-900 mb-1">Order QR Prints</h1>
      <p className="text-gray-500 mb-6">
        Get your table QR codes printed and delivered by {BUSINESS.brand}. Each print shows your restaurant name and table.
      </p>

      {success && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 mb-6">
          <p className="font-semibold text-emerald-800"><PartyPopper className="w-4 h-4" aria-hidden="true" /> Order #{success} placed! We&apos;ll print and ship your QR codes.</p>
        </div>
      )}

      {products.length === 0 ? (
        <div className="bg-white rounded-xl border p-6 mb-6 text-gray-500">QR printing is not available right now.</div>
      ) : tables.length === 0 ? (
        <div className="bg-white rounded-xl border p-6 mb-6 text-gray-500">Add tables in Tables &amp; QR first, then order prints for them.</div>
      ) : (
        <div className="bg-white rounded-xl border p-5 mb-8 space-y-6">
          {/* 1. Item */}
          <div>
            <p className="font-semibold text-gray-900 mb-2">1. Choose the print type</p>
            <div className="grid sm:grid-cols-2 gap-3">
              {products.map((p) => (
                <button
                  key={p.id}
                  onClick={() => setProductId(p.id)}
                  className={`text-left rounded-xl border-2 p-4 transition ${productId === p.id ? "border-[#1E6FD9] bg-[#E8F3FE]" : "border-gray-200 hover:border-[#9CC4F0]"}`}
                >
                  <p className="font-semibold text-gray-900">{p.name}</p>
                  {p.description && <p className="text-xs text-gray-500 mt-0.5">{p.description}</p>}
                  <p className="text-[#1558B0] font-bold mt-2">₹{p.price} <span className="text-xs font-normal text-gray-500">per table</span></p>
                </button>
              ))}
            </div>
          </div>

          {/* 2. Tables */}
          <div>
            <p className="font-semibold text-gray-900 mb-2">2. Choose tables ({selected.size} selected)</p>
            <div className="space-y-3">
              {areas.map(([area, rows]) => (
                <div key={area} className="border rounded-lg p-3">
                  <div className="flex flex-wrap items-center justify-between mb-2 gap-2">
                    <p className="text-sm font-semibold text-gray-700"><MapPin className="w-4 h-4" aria-hidden="true" /> {area}</p>
                    <button onClick={() => toggleArea(rows)} className="text-xs text-[#1E6FD9] font-medium">
                      {rows.every((r) => selected.has(r.id)) ? "Clear" : "Select all"}
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {rows.map((t) => (
                      <button
                        key={t.id}
                        onClick={() => toggle(t.id)}
                        className={`px-3 py-1.5 rounded-lg text-sm border transition ${selected.has(t.id) ? "bg-[#1E6FD9] border-[#1E6FD9] text-white" : "bg-white border-gray-300 text-gray-700"}`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* 3. Delivery */}
          <div>
            <p className="font-semibold text-gray-900 mb-2">3. Delivery address</p>
            <div className="grid sm:grid-cols-2 gap-3">
              <input value={ship.shipName} onChange={(e) => setShip({ ...ship, shipName: e.target.value })} placeholder="Name" className={input} />
              <input value={ship.shipPhone} onChange={(e) => setShip({ ...ship, shipPhone: e.target.value.replace(/\D/g, "").slice(0, 10) })} placeholder="Mobile number" inputMode="numeric" className={input} />
              <input value={ship.shipAddress} onChange={(e) => setShip({ ...ship, shipAddress: e.target.value })} placeholder="Full address" className={`${input} sm:col-span-2`} />
              <input value={ship.shipCity} onChange={(e) => setShip({ ...ship, shipCity: e.target.value })} placeholder="City" className={input} />
              <input value={ship.shipPincode} onChange={(e) => setShip({ ...ship, shipPincode: e.target.value.replace(/\D/g, "").slice(0, 6) })} placeholder="PIN code" inputMode="numeric" className={input} />
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t pt-4">
            <p className="text-sm text-gray-600">
              {product ? `${selected.size} × ${product.name} (₹${product.price})` : ""}
              <span className="block text-xl font-bold text-gray-900">Total ₹{total.toLocaleString("en-IN")}</span>
            </p>
            <button
              onClick={placeOrder}
              disabled={paying || selected.size === 0 || !product || !paymentsAvailable}
              className="px-6 py-3 bg-[#1E6FD9] hover:bg-[#1558B0] disabled:bg-[#9CC4F0] text-white font-semibold rounded-xl"
            >
              {paying ? "Opening payment..." : `Pay ₹${total.toLocaleString("en-IN")} & Order`}
            </button>
          </div>
          {!paymentsAvailable && <p className="text-xs text-red-600">Online payments are not set up yet.</p>}
        </div>
      )}

      {/* My orders */}
      <h2 className="font-semibold text-gray-900 mb-3">My QR orders</h2>
      {orders.length === 0 ? (
        <p className="text-sm text-gray-500">No orders yet.</p>
      ) : (
        <div className="space-y-3">
          {orders.map((o) => (
            <div key={o.id} className="bg-white rounded-xl border p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold text-gray-900">
                  #{o.orderNumber} · {o.quantity} × {o.productName} · ₹{o.total}
                </p>
                <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${STATUS_LABEL[o.status]?.color || "bg-gray-100"}`}>
                  {STATUS_LABEL[o.status]?.label || o.status}
                </span>
              </div>
              <p className="text-xs text-gray-500 mt-1">
                {o.tables.map((t) => `${t.areaName} · ${t.label}`).join(", ")}
              </p>
              {o.trackingInfo && <p className="text-sm text-[#1558B0] mt-1"><Truck className="w-4 h-4" aria-hidden="true" /> {o.trackingInfo}</p>}
              <p className="text-xs text-gray-400 mt-1">{new Date(o.createdAt).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
