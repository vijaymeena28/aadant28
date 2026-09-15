"use client";
import { useState, useEffect } from "react";

export default function CustomersPage() {
  const [customers, setCustomers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/customers")
      .then((res) => res.json())
      .then((data) => { if (data.success) setCustomers(data.data); })
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return <p className="text-gray-500 py-20 text-center">Loading...</p>;
  }

  return (
    <div>
      <h1 className="text-2xl font-bold text-gray-900 mb-1">Customers</h1>
      <p className="text-gray-500 mb-6">{customers.length} customers found</p>

      {customers.length === 0 ? (
        <div className="bg-white rounded-xl border p-10 text-center">
          <p className="text-3xl mb-3">👥</p>
          <p className="text-gray-500">No customers yet</p>
        </div>
      ) : (
        <div className="bg-white rounded-xl border overflow-hidden">
          <table className="w-full">
            <thead className="bg-gray-50 border-b">
              <tr>
                <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500">Name</th>
                <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500">Phone</th>
                <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500">Orders</th>
                <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500">Spend</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {customers.map((c: any) => (
                <tr key={c.id} className="hover:bg-gray-50">
                  <td className="px-5 py-3 font-medium">{c.name || "Walk-in"}</td>
                  <td className="px-5 py-3 text-sm text-gray-600">{c.phone || "-"}</td>
                  <td className="px-5 py-3 text-sm">{c.totalOrders}</td>
                  <td className="px-5 py-3 text-sm font-medium">₹{Number(c.totalSpend).toFixed(0)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}