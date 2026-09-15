"use client";

import { useState, useEffect } from "react";

interface Order {
  id: string;
  orderNumber: number;
  status: string;
  tableLabel: string;
  customerName: string | null;
  total: number;
  subtotal: number;
  tax: number;
  createdAt: string;
  items: any[];
}

export default function BillingPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);

  useEffect(() => {
    const fetchOrders = async () => {
      try {
        const res = await fetch("/api/orders?today=true");
        const data = await res.json();
        if (data.success) setOrders(data.data);
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    };
    fetchOrders();
  }, []);

  const formatTime = (date: string) => {
    return new Date(date).toLocaleTimeString("en-IN", {
      hour: "numeric", minute: "2-digit", hour12: true,
    });
  };

  const todayRevenue = orders
    .filter((o) => o.status === "COMPLETED")
    .reduce((sum, o) => sum + o.total, 0);

  const totalOrders = orders.length;
  const completedOrders = orders.filter((o) => o.status === "COMPLETED").length;

  if (loading) return <p className="text-gray-500 py-20 text-center">Loading billing...</p>;

  return (
    <div>
      <h1 className="text-2xl font-bold text-gray-900 mb-1">Billing</h1>
      <p className="text-gray-500 mb-6">Today&apos;s orders and revenue</p>

      {/* Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
        <div className="bg-white rounded-xl border p-5">
          <p className="text-sm text-gray-500 mb-1">Today&apos;s Revenue</p>
          <p className="text-2xl font-bold text-green-600">₹{todayRevenue.toFixed(0)}</p>
        </div>
        <div className="bg-white rounded-xl border p-5">
          <p className="text-sm text-gray-500 mb-1">Total Orders</p>
          <p className="text-2xl font-bold text-gray-900">{totalOrders}</p>
        </div>
        <div className="bg-white rounded-xl border p-5">
          <p className="text-sm text-gray-500 mb-1">Completed</p>
          <p className="text-2xl font-bold text-purple-600">{completedOrders}</p>
        </div>
      </div>

      {/* Orders Table */}
      {orders.length === 0 ? (
        <div className="bg-white rounded-xl border p-10 text-center">
          <p className="text-3xl mb-3">🧾</p>
          <p className="text-gray-500">No orders today</p>
        </div>
      ) : (
        <div className="bg-white rounded-xl border overflow-hidden">
          <table className="w-full">
            <thead className="bg-gray-50 border-b">
              <tr>
                <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase">Order</th>
                <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase">Table</th>
                <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase">Customer</th>
                <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase">Items</th>
                <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase">Total</th>
                <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase">Status</th>
                <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase">Time</th>
                <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase">Bill</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {orders.map((order) => (
                <tr key={order.id} className="hover:bg-gray-50">
                  <td className="px-5 py-3 font-bold text-gray-900">#{order.orderNumber}</td>
                  <td className="px-5 py-3 text-sm">🪑 {order.tableLabel}</td>
                  <td className="px-5 py-3 text-sm text-gray-600">{order.customerName || "—"}</td>
                  <td className="px-5 py-3 text-sm">{order.items.length} items</td>
                  <td className="px-5 py-3 text-sm font-medium">₹{order.total.toFixed(0)}</td>
                  <td className="px-5 py-3">
                    <span className={`text-xs px-2 py-1 rounded-full font-medium ${
                      order.status === "COMPLETED" ? "bg-green-100 text-green-700" :
                      order.status === "CANCELLED" ? "bg-red-100 text-red-700" :
                      order.status === "NEW" ? "bg-blue-100 text-blue-700" :
                      "bg-yellow-100 text-yellow-700"
                    }`}>{order.status}</span>
                  </td>
                  <td className="px-5 py-3 text-sm text-gray-500">{formatTime(order.createdAt)}</td>
                  <td className="px-5 py-3">
                    <button onClick={() => setSelectedOrder(order)}
                      className="text-sm text-orange-500 hover:text-orange-600 font-medium">
                      View
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Bill Detail Modal */}
      {selectedOrder && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl p-6 max-w-md w-full">
            <div className="flex justify-between mb-4">
              <h2 className="text-xl font-bold">Bill — #{selectedOrder.orderNumber}</h2>
              <button onClick={() => setSelectedOrder(null)} className="text-gray-400 text-xl">✕</button>
            </div>

            <div className="text-sm space-y-1 mb-4">
              <p><span className="text-gray-500">Table:</span> {selectedOrder.tableLabel}</p>
              <p><span className="text-gray-500">Customer:</span> {selectedOrder.customerName || "Walk-in"}</p>
              <p><span className="text-gray-500">Status:</span> {selectedOrder.status}</p>
            </div>

            <div className="border-t border-b py-3 mb-3">
              {selectedOrder.items.map((item, i) => (
                <div key={i} className="flex justify-between text-sm mb-1">
                  <span>{item.quantity}× {item.name} {item.variant ? `(${item.variant})` : ""}</span>
                  <span>₹{item.price}</span>
                </div>
              ))}
            </div>

            <div className="space-y-1 text-sm">
              <div className="flex justify-between"><span className="text-gray-500">Subtotal</span><span>₹{selectedOrder.subtotal.toFixed(2)}</span></div>
              <div className="flex justify-between"><span className="text-gray-500">Tax</span><span>₹{selectedOrder.tax.toFixed(2)}</span></div>
              <div className="flex justify-between font-bold text-base pt-2 border-t mt-2">
                <span>Total</span><span>₹{selectedOrder.total.toFixed(2)}</span>
              </div>
            </div>

            <button onClick={() => window.print()}
              className="w-full mt-4 py-2.5 bg-orange-500 hover:bg-orange-600 text-white font-medium rounded-lg transition text-sm">
              🖨️ Print Bill
            </button>
          </div>
        </div>
      )}
    </div>
  );
}