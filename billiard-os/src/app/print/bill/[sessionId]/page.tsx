"use client";

import { useEffect, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";

interface BillItem {
  name: string;
  variant: string | null;
  addons: string[];
  quantity: number;
  total: number;
}

interface Invoice {
  invoiceNumber: string;
  createdAt: string;
  restaurantName: string;
  restaurantAddr: string | null;
  restaurantGst: string | null;
  tableLabel: string;
  customerName: string | null;
  subtotal: number;
  discount: number;
  serviceCharge: number;
  deliveryCharge?: number;
  taxLabel: string;
  taxPercent: number;
  taxAmount: number;
  total: number;
  paidOnline: number;
  paymentMethod: string;
  // Split ho toh "Cash ₹500 + UPI ₹700"
  paymentLabel?: string;
}

interface Draft {
  subtotal: number;
  discount: number;
  serviceCharge: number;
  deliveryCharge?: number;
  taxAmount: number;
  paidOnline: number;
  due: number;
  total: number;
  upi: { qr: string; upiId: string; payeeName: string | null } | null;
}

interface BillData {
  tableLabel: string;
  customerName: string | null;
  customerPhone?: string | null;
  // Parcel / Delivery
  orderType?: string;
  deliveryAddress?: string | null;
  items: BillItem[];
  invoice: Invoice | null;
  draft: Draft | null;
  restaurant: {
    name: string;
    logo: string | null;
    address: string | null;
    city: string | null;
    phone: string | null;
    gstNumber: string | null;
    taxLabel: string;
    taxPercent: number;
  };
}

const PAY_LABEL: Record<string, string> = { ONLINE: "Online payment", CASH: "Cash", UPI: "UPI", CARD: "Card", OTHER: "Other" };

// Thermal printer (80mm / 58mm) friendly bill — dashboard layout ke bahar, taaki sidebar print na ho.
// Emoji nahi — ESC/POS printer pe kachra chhapta hai.
// ?autoprint=1 → khulte hi print (sirf settle ke turant baad). ?w=58 → 58mm paper. ?discount= → unpaid bill ka discount
export default function PrintBillPage() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const params = useSearchParams();
  const width = params.get("w") === "58" ? "58mm" : "80mm";
  const autoPrint = params.get("autoprint") === "1";
  const discount = params.get("discount") || "";
  const [data, setData] = useState<BillData | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const q = new URLSearchParams({ sessionId });
    if (discount) q.set("discount", discount);
    fetch(`/billiard/api/billing?${q}`)
      .then((r) => r.json())
      .then((json) => {
        if (json.success) setData(json.data);
        else setError(json.error);
      })
      .catch(() => setError("Could not load bill"));
  }, [sessionId, discount]);

  useEffect(() => {
    if (!autoPrint || !(data?.invoice || data?.draft)) return;
    const t = setTimeout(() => window.print(), 300);
    return () => clearTimeout(t);
  }, [data, autoPrint]);

  if (error) return <p className="p-6 text-center text-red-600">{error}</p>;
  if (!data) return <p className="p-6 text-center text-gray-500">Loading bill...</p>;

  const inv = data.invoice;
  const draft = data.draft;
  const r = data.restaurant;
  if (!inv && !draft) return <p className="p-6 text-center text-gray-500">No bill has been generated for this table yet.</p>;

  const amounts = inv
    ? { subtotal: inv.subtotal, discount: inv.discount, serviceCharge: inv.serviceCharge, deliveryCharge: inv.deliveryCharge ?? 0, taxAmount: inv.taxAmount, total: inv.total }
    : draft!;
  const taxLabel = inv?.taxLabel ?? r.taxLabel;
  const taxPercent = inv?.taxPercent ?? r.taxPercent;
  const name = inv?.restaurantName ?? r.name;
  const addr = inv ? inv.restaurantAddr : [r.address, r.city].filter(Boolean).join(", ") || null;
  const gst = inv ? inv.restaurantGst : r.gstNumber;
  const dt = new Date(inv?.createdAt ?? Date.now()).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    dateStyle: "medium",
    timeStyle: "short",
  });
  const money = (n: number) => n.toFixed(2);
  const toggle = new URLSearchParams(params.toString());
  toggle.set("w", width === "80mm" ? "58" : "80");
  toggle.delete("autoprint");

  return (
    <div className="bg-white min-h-screen">
      <style>{`@media print { .no-print { display: none } @page { size: ${width} auto; margin: 3mm } }`}</style>
      <div className="mx-auto p-3 font-mono text-[12px] leading-snug text-black" style={{ maxWidth: width }}>
        <div className="text-center mb-2">
          {r.logo && (
            // Thermal printer rang nahi chhaapta — black & white
            // eslint-disable-next-line @next/next/no-img-element
            <img src={r.logo} alt="" className="mx-auto mb-1 rounded-full object-cover" style={{ width: "20mm", height: "20mm", filter: "grayscale(1) contrast(1.2)" }} />
          )}
          <p className="font-bold text-base">{name}</p>
          {addr && <p>{addr}</p>}
          {r.phone && <p>Ph: {r.phone}</p>}
          {gst && <p>GSTIN: {gst}</p>}
        </div>
        {!inv && <p className="text-center font-bold border border-black my-1">BILL - PAYMENT PENDING</p>}
        <div className="border-t border-dashed border-black my-1" />
        <div className="flex justify-between gap-2">
          <span>{inv ? `Bill: ${inv.invoiceNumber}` : "Bill (unpaid)"}</span>
          <span>{data.orderType && data.orderType !== "DINE_IN" ? "" : "Table: "}{inv?.tableLabel ?? data.tableLabel}</span>
        </div>
        <p>{dt}</p>
        {(inv?.customerName ?? data.customerName) && <p>Customer: {inv?.customerName ?? data.customerName}</p>}
        {data.orderType === "DELIVERY" && (
          <>
            {data.customerPhone && <p>Phone: {data.customerPhone}</p>}
            {data.deliveryAddress && <p>Deliver to: {data.deliveryAddress}</p>}
          </>
        )}
        <div className="border-t border-dashed border-black my-1" />

        {data.items.map((item, i) => (
          <div key={i} className="mb-0.5">
            <div className="flex justify-between gap-2">
              <span>
                {item.quantity} x {item.name}
                {item.variant ? ` (${item.variant})` : ""}
              </span>
              <span>{money(item.total)}</span>
            </div>
            {item.addons.length > 0 && <p className="pl-3">+ {item.addons.join(", ")}</p>}
          </div>
        ))}

        <div className="border-t border-dashed border-black my-1" />
        <div className="flex justify-between"><span>Subtotal</span><span>{money(amounts.subtotal)}</span></div>
        {amounts.discount > 0 && <div className="flex justify-between"><span>Discount</span><span>-{money(amounts.discount)}</span></div>}
        {amounts.serviceCharge > 0 && <div className="flex justify-between"><span>Service Charge</span><span>{money(amounts.serviceCharge)}</span></div>}
        {(amounts.deliveryCharge ?? 0) > 0 && <div className="flex justify-between"><span>Delivery Charge</span><span>{money(amounts.deliveryCharge ?? 0)}</span></div>}
        {amounts.taxAmount > 0 && (
          <>
            <div className="flex justify-between"><span>C{taxLabel} ({taxPercent / 2}%)</span><span>{money(amounts.taxAmount / 2)}</span></div>
            <div className="flex justify-between"><span>S{taxLabel} ({taxPercent / 2}%)</span><span>{money(amounts.taxAmount / 2)}</span></div>
          </>
        )}
        <div className="border-t border-dashed border-black my-1" />
        <div className="flex justify-between font-bold text-sm"><span>TOTAL</span><span>Rs. {money(amounts.total)}</span></div>

        {inv ? (
          inv.paidOnline > 0 && inv.paidOnline < inv.total ? (
            <>
              <p>Paid online: Rs. {money(inv.paidOnline)}</p>
              <p>Paid at counter ({inv.paymentLabel ?? PAY_LABEL[inv.paymentMethod] ?? inv.paymentMethod}): Rs. {money(inv.total - inv.paidOnline)}</p>
            </>
          ) : (
            <p>Paid via {inv.paymentMethod === "ONLINE" ? PAY_LABEL.ONLINE : inv.paymentLabel ?? PAY_LABEL[inv.paymentMethod] ?? inv.paymentMethod}</p>
          )
        ) : (
          <>
            {draft!.paidOnline > 0 && <p>Already paid online: Rs. {money(draft!.paidOnline)}</p>}
            <div className="flex justify-between font-bold text-sm"><span>AMOUNT DUE</span><span>Rs. {money(draft!.due)}</span></div>
            {draft!.upi && (
              <div className="text-center mt-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={draft!.upi.qr} alt="UPI QR code" className="mx-auto" style={{ width: width === "58mm" ? "40mm" : "50mm" }} />
                <p>Scan to pay with any UPI app</p>
                <p>{draft!.upi.upiId}</p>
              </div>
            )}
          </>
        )}
        <div className="border-t border-dashed border-black my-1" />
        <p className="text-center mt-2">Thank you! Visit again</p>

        <div className="no-print mt-6 space-y-2 font-sans text-sm">
          <div className="flex gap-2">
            <button onClick={() => window.print()} className="flex-1 py-2 bg-[#1E6FD9] text-white rounded-lg">
              Print
            </button>
            <button onClick={() => window.close()} className="flex-1 py-2 bg-gray-100 rounded-lg">
              Close
            </button>
          </div>
          <a href={`?${toggle}`} className="block text-center text-[#1E6FD9]">
            Switch to {width === "80mm" ? "58mm" : "80mm"} paper
          </a>
        </div>
      </div>
    </div>
  );
}
