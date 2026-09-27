"use client";

import { useState, useEffect, useCallback } from "react";

interface BillItem {
  name: string;
  variant: string | null;
  addons: string[];
  quantity: number;
  total: number;
}

interface OpenTable {
  sessionId: string;
  tableLabel: string;
  customerName: string | null;
  customerPhone: string | null;
  startedAt: string;
  pendingInKitchen: number;
  orders: { id: string; orderNumber: number; status: string; total: number }[];
  items: BillItem[];
  preview: { subtotal: number };
}

interface InvoiceRow {
  id: string;
  sessionId: string;
  invoiceNumber: string;
  tableLabel: string | null;
  customerName: string | null;
  total: number;
  paymentMethod: string | null;
  createdAt: string;
}

const PAYMENT_METHODS = [
  { key: "CASH", label: "💵 Cash" },
  { key: "UPI", label: "📱 UPI" },
  { key: "CARD", label: "💳 Card" },
  { key: "OTHER", label: "Other" },
];

const round2 = (n: number) => Math.round(n * 100) / 100;

export default function BillingPage() {
  const [openTables, setOpenTables] = useState<OpenTable[]>([]);
  const [invoices, setInvoices] = useState<InvoiceRow[]>([]);
  const [taxPercent, setTaxPercent] = useState(0);
  const [serviceChargePercent, setServiceChargePercent] = useState(0);
  const [loading, setLoading] = useState(true);

  const [settling, setSettling] = useState<OpenTable | null>(null);
  const [discount, setDiscount] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("CASH");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  const fetchBilling = useCallback(async () => {
    try {
      const res = await fetch("/api/billing");
      const data = await res.json();
      if (data.success) {
        setOpenTables(data.data.openTables);
        setInvoices(data.data.invoices);
        setTaxPercent(data.data.taxPercent);
        setServiceChargePercent(data.data.serviceChargePercent);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchBilling();
    const interval = setInterval(fetchBilling, 15000);
    return () => clearInterval(interval);
  }, [fetchBilling]);

  const openSettle = (table: OpenTable) => {
    setSettling(table);
    setDiscount("");
    setPaymentMethod("CASH");
    setNotes("");
  };

  // Live preview — server bhi same formula use karta hai
  const bill = (() => {
    const subtotal = settling?.preview.subtotal || 0;
    const d = Math.min(Math.max(parseFloat(discount) || 0, 0), subtotal);
    const taxable = subtotal - d;
    const sc = round2((taxable * serviceChargePercent) / 100);
    const tax = round2(((taxable + sc) * taxPercent) / 100);
    return { subtotal, discount: d, serviceCharge: sc, tax, total: round2(taxable + sc + tax) };
  })();

  const handleSettle = async () => {
    if (!settling) return;
    setSaving(true);
    try {
      const res = await fetch("/api/billing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: settling.sessionId,
          discount: bill.discount,
          paymentMethod,
          notes: notes || undefined,
        }),
      });
      const data = await res.json();
      if (data.success) {
        const sessionId = settling.sessionId;
        setSettling(null);
        fetchBilling();
        if (data.data.invoice) window.open(`/print/bill/${sessionId}`, "_blank");
      } else {
        alert(data.error);
      }
    } catch {
      alert("Something went wrong");
    } finally {
      setSaving(false);
    }
  };

  const formatTime = (date: string) =>
    new Date(date).toLocaleTimeString("en-IN", {
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
      timeZone: "Asia/Kolkata",
    });

  const todayRevenue = invoices.reduce((sum, i) => sum + i.total, 0);
  const byMethod = invoices.reduce<Record<string, number>>((acc, i) => {
    const k = i.paymentMethod || "OTHER";
    acc[k] = (acc[k] || 0) + i.total;
    return acc;
  }, {});

  if (loading) return <p className="text-gray-500 py-20 text-center">Loading billing...</p>;

  return (
    <div>
      <h1 className="text-2xl font-bold text-gray-900 mb-1">Billing</h1>
      <p className="text-gray-500 mb-6">Table ka bill banao, payment lo, table free karo</p>

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <div className="bg-white rounded-xl border p-5">
          <p className="text-sm text-gray-500 mb-1">Today&apos;s Collection</p>
          <p className="text-2xl font-bold text-green-600">₹{todayRevenue.toFixed(0)}</p>
        </div>
        <div className="bg-white rounded-xl border p-5">
          <p className="text-sm text-gray-500 mb-1">Bills Today</p>
          <p className="text-2xl font-bold text-gray-900">{invoices.length}</p>
        </div>
        <div className="bg-white rounded-xl border p-5">
          <p className="text-sm text-gray-500 mb-1">Open Tables</p>
          <p className="text-2xl font-bold text-orange-600">{openTables.length}</p>
        </div>
        <div className="bg-white rounded-xl border p-5">
          <p className="text-sm text-gray-500 mb-1">Cash / UPI / Card</p>
          <p className="text-sm font-semibold text-gray-900 mt-2">
            ₹{(byMethod.CASH || 0).toFixed(0)} / ₹{(byMethod.UPI || 0).toFixed(0)} / ₹
            {(byMethod.CARD || 0).toFixed(0)}
          </p>
        </div>
      </div>

      {/* Open Tables */}
      <h2 className="font-semibold text-gray-900 mb-3">Open Tables</h2>
      {openTables.length === 0 ? (
        <div className="bg-white rounded-xl border p-8 text-center mb-8">
          <p className="text-3xl mb-2">🪑</p>
          <p className="text-gray-500">Abhi koi table occupied nahi hai</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 mb-8">
          {openTables.map((t) => (
            <div key={t.sessionId} className="bg-white rounded-xl border p-4">
              <div className="flex items-center justify-between mb-2">
                <span className="font-bold text-lg">🪑 {t.tableLabel}</span>
                <span className="text-xs text-gray-400">since {formatTime(t.startedAt)}</span>
              </div>
              {t.customerName && (
                <p className="text-sm text-gray-600 mb-2">
                  👤 {t.customerName} {t.customerPhone && `• ${t.customerPhone}`}
                </p>
              )}
              <p className="text-sm text-gray-500 mb-1">
                {t.orders.length} order{t.orders.length !== 1 && "s"} • {t.items.length} items
              </p>
              {t.pendingInKitchen > 0 && (
                <p className="text-xs text-yellow-700 bg-yellow-50 rounded px-2 py-1 mb-2">
                  ⏳ {t.pendingInKitchen} order kitchen mein hai
                </p>
              )}
              <div className="flex items-center justify-between mt-3">
                <span className="font-bold text-lg">₹{t.preview.subtotal.toFixed(0)}</span>
                <button
                  onClick={() => openSettle(t)}
                  className="px-4 py-2 bg-orange-500 hover:bg-orange-600 text-white font-semibold rounded-lg text-sm transition"
                >
                  {t.items.length === 0 ? "Close Table" : "🧾 Settle Bill"}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Today's Invoices */}
      <h2 className="font-semibold text-gray-900 mb-3">Today&apos;s Bills</h2>
      {invoices.length === 0 ? (
        <div className="bg-white rounded-xl border p-8 text-center">
          <p className="text-3xl mb-2">🧾</p>
          <p className="text-gray-500">Aaj koi bill nahi bana</p>
        </div>
      ) : (
        <div className="bg-white rounded-xl border overflow-x-auto">
          <table className="w-full min-w-[600px]">
            <thead className="bg-gray-50 border-b">
              <tr>
                {["Bill No.", "Table", "Customer", "Payment", "Total", "Time", ""].map((h) => (
                  <th key={h} className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y">
              {invoices.map((inv) => (
                <tr key={inv.id} className="hover:bg-gray-50">
                  <td className="px-5 py-3 font-bold text-gray-900">{inv.invoiceNumber}</td>
                  <td className="px-5 py-3 text-sm">🪑 {inv.tableLabel || "—"}</td>
                  <td className="px-5 py-3 text-sm text-gray-600">{inv.customerName || "—"}</td>
                  <td className="px-5 py-3 text-sm">{inv.paymentMethod || "—"}</td>
                  <td className="px-5 py-3 text-sm font-medium">₹{inv.total.toFixed(2)}</td>
                  <td className="px-5 py-3 text-sm text-gray-500">{formatTime(inv.createdAt)}</td>
                  <td className="px-5 py-3">
                    <a
                      href={`/print/bill/${inv.sessionId}`}
                      target="_blank"
                      className="text-sm text-orange-500 hover:text-orange-600 font-medium"
                    >
                      🖨️ Print
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Settle Modal */}
      {settling && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl p-6 max-w-md w-full max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between mb-4">
              <h2 className="text-xl font-bold">Bill — 🪑 {settling.tableLabel}</h2>
              <button onClick={() => setSettling(null)} className="text-gray-400 text-xl">✕</button>
            </div>

            {settling.pendingInKitchen > 0 && (
              <p className="text-sm text-red-600 bg-red-50 rounded-lg p-3 mb-4">
                ⚠️ {settling.pendingInKitchen} order abhi kitchen mein hai. Pehle Live Orders se
                Ready ya Cancel karo.
              </p>
            )}

            {settling.items.length === 0 ? (
              <p className="text-sm text-gray-500 mb-4">
                Is table ke saare orders cancel hain. Table free karni hai?
              </p>
            ) : (
              <>
                <div className="border-t border-b py-3 mb-3 max-h-60 overflow-y-auto">
                  {settling.items.map((item, i) => (
                    <div key={i} className="flex justify-between text-sm mb-1">
                      <span>
                        {item.quantity}× {item.name} {item.variant ? `(${item.variant})` : ""}
                        {item.addons.length > 0 && (
                          <span className="text-gray-400"> + {item.addons.join(", ")}</span>
                        )}
                      </span>
                      <span>₹{item.total.toFixed(2)}</span>
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-2 gap-3 mb-3">
                  <div>
                    <label className="block text-xs text-gray-500 mb-1">Discount (₹)</label>
                    <input
                      type="number"
                      min={0}
                      value={discount}
                      onChange={(e) => setDiscount(e.target.value)}
                      placeholder="0"
                      className="w-full px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-orange-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-gray-500 mb-1">Note (optional)</label>
                    <input
                      type="text"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      className="w-full px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-orange-500"
                    />
                  </div>
                </div>

                <div className="space-y-1 text-sm mb-4">
                  <div className="flex justify-between"><span className="text-gray-500">Subtotal</span><span>₹{bill.subtotal.toFixed(2)}</span></div>
                  {bill.discount > 0 && (
                    <div className="flex justify-between text-green-600"><span>Discount</span><span>−₹{bill.discount.toFixed(2)}</span></div>
                  )}
                  {bill.serviceCharge > 0 && (
                    <div className="flex justify-between"><span className="text-gray-500">Service Charge ({serviceChargePercent}%)</span><span>₹{bill.serviceCharge.toFixed(2)}</span></div>
                  )}
                  <div className="flex justify-between"><span className="text-gray-500">GST ({taxPercent}%)</span><span>₹{bill.tax.toFixed(2)}</span></div>
                  <div className="flex justify-between font-bold text-base pt-2 border-t mt-2">
                    <span>Total</span><span>₹{bill.total.toFixed(2)}</span>
                  </div>
                </div>

                <p className="text-xs text-gray-500 mb-2">Payment method</p>
                <div className="grid grid-cols-4 gap-2 mb-4">
                  {PAYMENT_METHODS.map((m) => (
                    <button
                      key={m.key}
                      onClick={() => setPaymentMethod(m.key)}
                      className={`py-2 rounded-lg text-xs font-medium border transition ${
                        paymentMethod === m.key
                          ? "bg-orange-500 text-white border-orange-500"
                          : "bg-white text-gray-700 hover:bg-gray-50"
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </>
            )}

            <button
              onClick={handleSettle}
              disabled={saving || settling.pendingInKitchen > 0}
              className="w-full py-3 bg-green-500 hover:bg-green-600 disabled:bg-gray-300 text-white font-bold rounded-xl transition"
            >
              {saving
                ? "Saving..."
                : settling.items.length === 0
                ? "Close Table"
                : `✅ Paid ₹${bill.total.toFixed(0)} — Close Table`}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
