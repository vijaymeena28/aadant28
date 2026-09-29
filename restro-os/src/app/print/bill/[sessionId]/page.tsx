"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";

// Thermal printer (80mm) friendly bill — dashboard layout ke bahar, taaki sidebar print na ho
export default function PrintBillPage() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch(`/api/billing?sessionId=${sessionId}`)
      .then((r) => r.json())
      .then((json) => {
        if (json.success) setData(json.data);
        else setError(json.error);
      })
      .catch(() => setError("Could not load bill"));
  }, [sessionId]);

  useEffect(() => {
    if (data?.invoice) setTimeout(() => window.print(), 300);
  }, [data]);

  if (error) return <p className="p-6 text-center text-red-600">{error}</p>;
  if (!data) return <p className="p-6 text-center text-gray-500">Loading bill...</p>;

  const inv = data.invoice;
  const r = data.restaurant;
  if (!inv) return <p className="p-6 text-center text-gray-500">No bill has been generated for this table yet.</p>;

  const dt = new Date(inv.createdAt).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    dateStyle: "medium",
    timeStyle: "short",
  });

  return (
    <div className="bg-white min-h-screen">
      <style>{`@media print { .no-print { display: none } @page { size: 80mm auto; margin: 4mm } }`}</style>
      <div className="mx-auto p-4 font-mono text-[12px] leading-snug text-black" style={{ maxWidth: "80mm" }}>
        <div className="text-center mb-2">
          <p className="font-bold text-base">{inv.restaurantName}</p>
          {inv.restaurantAddr && <p>{inv.restaurantAddr}</p>}
          {r.phone && <p>Ph: {r.phone}</p>}
          {inv.restaurantGst && <p>GSTIN: {inv.restaurantGst}</p>}
        </div>
        <div className="border-t border-dashed border-black my-1" />
        <div className="flex justify-between"><span>Bill: {inv.invoiceNumber}</span><span>Table: {inv.tableLabel}</span></div>
        <p>{dt}</p>
        {inv.customerName && <p>Customer: {inv.customerName}</p>}
        <div className="border-t border-dashed border-black my-1" />

        {data.items.map((item: any, i: number) => (
          <div key={i} className="mb-0.5">
            <div className="flex justify-between gap-2">
              <span>
                {item.quantity} x {item.name}
                {item.variant ? ` (${item.variant})` : ""}
              </span>
              <span>{item.total.toFixed(2)}</span>
            </div>
            {item.addons.length > 0 && <p className="pl-3">+ {item.addons.join(", ")}</p>}
          </div>
        ))}

        <div className="border-t border-dashed border-black my-1" />
        <div className="flex justify-between"><span>Subtotal</span><span>{inv.subtotal.toFixed(2)}</span></div>
        {inv.discount > 0 && <div className="flex justify-between"><span>Discount</span><span>-{inv.discount.toFixed(2)}</span></div>}
        {inv.serviceCharge > 0 && <div className="flex justify-between"><span>Service Charge</span><span>{inv.serviceCharge.toFixed(2)}</span></div>}
        {inv.taxAmount > 0 && (
          <>
            <div className="flex justify-between"><span>C{inv.taxLabel} ({inv.taxPercent / 2}%)</span><span>{(inv.taxAmount / 2).toFixed(2)}</span></div>
            <div className="flex justify-between"><span>S{inv.taxLabel} ({inv.taxPercent / 2}%)</span><span>{(inv.taxAmount / 2).toFixed(2)}</span></div>
          </>
        )}
        <div className="border-t border-dashed border-black my-1" />
        <div className="flex justify-between font-bold text-sm"><span>TOTAL</span><span>₹{inv.total.toFixed(2)}</span></div>
        {inv.paidOnline > 0 && inv.paidOnline < inv.total ? (
          <>
            <p>Paid online: ₹{inv.paidOnline.toFixed(2)}</p>
            <p>Paid at counter ({inv.paymentMethod}): ₹{(inv.total - inv.paidOnline).toFixed(2)}</p>
          </>
        ) : (
          <p>Paid via {inv.paymentMethod === "ONLINE" ? "Online payment" : inv.paymentMethod}</p>
        )}
        <div className="border-t border-dashed border-black my-1" />
        <p className="text-center mt-2">Thank you! Visit again 🙏</p>

        <div className="no-print mt-6 flex gap-2">
          <button onClick={() => window.print()} className="flex-1 py-2 bg-[#1E6FD9] text-white rounded-lg font-sans text-sm">
            🖨️ Print
          </button>
          <button onClick={() => window.close()} className="flex-1 py-2 bg-gray-100 rounded-lg font-sans text-sm">
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
