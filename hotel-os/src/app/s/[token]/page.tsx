"use client";

import { useState } from "react";
import Script from "next/script";
import { useParams } from "next/navigation";
import { toast } from "sonner";
import { BedDouble, CheckCircle2, Clock, CreditCard, Hourglass, Phone, Wallet, XCircle } from "lucide-react";
import { confirmDialog } from "@/components/dialogs";
import { usePolling } from "@/lib/use-polling";
import { inr, shortDate } from "@/lib/hotel/ui";

// Customer ka status page — request bhejne ke baad yahi khula rehta hai.
// Hotel confirm kare toh yahin advance ka option (UPI / Cash / Razorpay) aa jaata hai.

interface Status {
  status: "PENDING" | "ACCEPTED" | "REJECTED" | "CANCELLED";
  rejectReason: string | null;
  hotel: { name: string; logo: string | null; phone: string | null; address: string };
  guestName: string;
  roomType: string;
  roomNumber: string | null;
  bookingNumber: string | null;
  bookingCancelled: boolean;
  checkIn: string;
  checkOut: string;
  nights: number;
  adults: number;
  children: number;
  estimate: number;
  advance: {
    amount: number;
    status: "NONE" | "PENDING" | "CLAIMED" | "PAID";
    method: string | null;
    options: { upi: boolean; razorpay: boolean; cash: boolean } | null;
    upi: { link: string; qr: string; upiId: string; payeeName: string } | null;
  };
}

type RazorpayCtor = new (opts: Record<string, unknown>) => { open: () => void; on: (e: string, cb: () => void) => void };

export default function RequestStatusPage() {
  const { token } = useParams<{ token: string }>();
  const [s, setS] = useState<Status | null>(null);
  const [missing, setMissing] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    const res = await fetch(`/hotel/api/public/request/${token}`);
    const j = await res.json().catch(() => null);
    if (j?.success) setS(j.data);
    else if (res.status === 404) setMissing(true);
  };
  // Hotel ka jawab / payment pakka hone tak har 10 sec
  const waiting = !s || s.status === "PENDING" || (s.status === "ACCEPTED" && (s.advance.status === "PENDING" || s.advance.status === "CLAIMED"));
  usePolling(load, 10000, { enabled: waiting });

  const act = async (action: string, extra: object = {}) => {
    setBusy(true);
    try {
      const res = await fetch(`/hotel/api/public/request/${token}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, ...extra }),
      });
      const j = await res.json();
      if (!j.success) toast.error(j.error);
      return j.success ? j.data ?? true : null;
    } catch {
      toast.error("Could not connect. Check your internet.");
      return null;
    } finally {
      setBusy(false);
      load();
    }
  };

  const cancel = async () => {
    if (!(await confirmDialog("Cancel your booking request?", { confirmLabel: "Cancel request", danger: true }))) return;
    if (await act("cancel")) toast.success("Request cancelled");
  };

  const payOnline = async () => {
    const order = await act("razorpay-order");
    if (!order) return;
    const Razorpay = (window as unknown as { Razorpay?: RazorpayCtor }).Razorpay;
    if (!Razorpay) return toast.error("Payment page did not load. Please refresh and try again.");
    const rzp = new Razorpay({
      key: order.keyId,
      order_id: order.orderId,
      amount: order.amount,
      currency: "INR",
      name: order.name,
      description: "Room advance",
      prefill: order.prefill,
      theme: { color: "#1E6FD9" },
      handler: async (r: { razorpay_payment_id: string; razorpay_order_id: string; razorpay_signature: string }) => {
        const ok = await act("razorpay-verify", {
          razorpayOrderId: r.razorpay_order_id,
          razorpayPaymentId: r.razorpay_payment_id,
          razorpaySignature: r.razorpay_signature,
        });
        if (ok) toast.success("Advance paid. Thank you!");
      },
    });
    rzp.open();
  };

  if (missing) {
    return (
      <main className="min-h-screen bg-[#F6FAFF] flex items-center justify-center p-6 text-center text-gray-600">
        This booking link is not valid.
      </main>
    );
  }
  if (!s) return <main className="min-h-screen bg-[#F6FAFF] flex items-center justify-center text-gray-500">Loading…</main>;

  const adv = s.advance;
  const advDue = s.status === "ACCEPTED" && !s.bookingCancelled && adv.status === "PENDING";

  return (
    <main className="min-h-screen bg-[#F6FAFF] pb-10">
      <Script src="https://checkout.razorpay.com/v1/checkout.js" strategy="afterInteractive" />
      <header className="bg-[#0F2E57] text-white px-4 py-5">
        <div className="max-w-xl mx-auto flex items-center gap-3">
          {s.hotel.logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={s.hotel.logo} alt="" className="w-12 h-12 rounded-xl object-cover bg-white" />
          ) : (
            <span className="w-12 h-12 rounded-xl bg-white/10 flex items-center justify-center"><BedDouble className="w-6 h-6" aria-hidden="true" /></span>
          )}
          <div className="min-w-0">
            <h1 className="text-lg font-bold truncate">{s.hotel.name}</h1>
            {s.hotel.address && <p className="text-xs text-white/70 truncate">{s.hotel.address}</p>}
          </div>
        </div>
      </header>

      <div className="max-w-xl mx-auto px-4 mt-4 space-y-4">
        {/* Haal */}
        <section className="bg-white rounded-2xl border border-[#D5E7FB] p-5 text-center">
          {s.status === "PENDING" && (
            <>
              <Hourglass className="w-10 h-10 mx-auto text-amber-500 mb-2" aria-hidden="true" />
              <h2 className="text-xl font-bold text-gray-900">Request sent</h2>
              <p className="text-gray-600 mt-1">Waiting for the hotel to confirm your room. Keep this page open; it updates by itself.</p>
            </>
          )}
          {s.status === "ACCEPTED" && !s.bookingCancelled && (
            <>
              <CheckCircle2 className="w-10 h-10 mx-auto text-green-600 mb-2" aria-hidden="true" />
              <h2 className="text-xl font-bold text-gray-900">Booking confirmed</h2>
              <p className="text-gray-600 mt-1">
                {s.bookingNumber}
                {s.roomNumber ? ` · Room ${s.roomNumber}` : ""}
              </p>
            </>
          )}
          {s.status === "ACCEPTED" && s.bookingCancelled && (
            <>
              <XCircle className="w-10 h-10 mx-auto text-red-500 mb-2" aria-hidden="true" />
              <h2 className="text-xl font-bold text-gray-900">Booking cancelled</h2>
              <p className="text-gray-600 mt-1">Please contact the hotel for details.</p>
            </>
          )}
          {s.status === "REJECTED" && (
            <>
              <XCircle className="w-10 h-10 mx-auto text-red-500 mb-2" aria-hidden="true" />
              <h2 className="text-xl font-bold text-gray-900">Room not available</h2>
              <p className="text-gray-600 mt-1">{s.rejectReason || "Sorry, the hotel could not confirm this request."}</p>
            </>
          )}
          {s.status === "CANCELLED" && (
            <>
              <XCircle className="w-10 h-10 mx-auto text-gray-400 mb-2" aria-hidden="true" />
              <h2 className="text-xl font-bold text-gray-900">Request cancelled</h2>
            </>
          )}
        </section>

        {/* Advance */}
        {s.status === "ACCEPTED" && !s.bookingCancelled && adv.status !== "NONE" && (
          <section className="bg-white rounded-2xl border border-[#D5E7FB] p-5">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-semibold text-gray-900">Advance</h3>
              <p className="text-xl font-bold text-[#1558B0]">{inr(adv.amount)}</p>
            </div>

            {adv.status === "PAID" && <p className="text-green-700 font-medium flex items-center gap-2"><CheckCircle2 className="w-4 h-4" aria-hidden="true" /> Received by the hotel. Thank you!</p>}
            {adv.status === "CLAIMED" && (
              <p className="text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-3 text-sm flex items-start gap-2">
                <Clock className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
                {adv.method === "CASH"
                  ? "Please pay the advance in cash at the reception. The hotel will mark it received."
                  : "The hotel will check your UPI payment and confirm it here."}
              </p>
            )}

            {advDue && adv.options && (
              <div className="space-y-3">
                {adv.options.upi && adv.upi && (
                  <div className="rounded-xl border p-3 text-center">
                    <p className="font-medium text-gray-900 mb-2">Pay by UPI</p>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={adv.upi.qr} alt="UPI QR code" className="w-48 h-48 mx-auto" />
                    <p className="text-xs text-gray-500 mt-1">{adv.upi.payeeName} · {adv.upi.upiId}</p>
                    <a href={adv.upi.link} className="mt-3 flex items-center justify-center gap-2 h-11 rounded-xl bg-[#1E6FD9] text-white font-semibold">
                      <Wallet className="w-4 h-4" aria-hidden="true" /> Open UPI app
                    </a>
                    <button disabled={busy} onClick={() => act("upi-paid")} className="mt-2 w-full h-11 rounded-xl border-2 border-[#1E6FD9] text-[#1558B0] font-semibold">
                      I have paid
                    </button>
                  </div>
                )}
                {adv.options.razorpay && (
                  <button disabled={busy} onClick={payOnline} className="w-full h-12 rounded-xl bg-[#0F2E57] text-white font-semibold flex items-center justify-center gap-2">
                    <CreditCard className="w-4 h-4" aria-hidden="true" /> Pay online (card / UPI / netbanking)
                  </button>
                )}
                {adv.options.cash && (
                  <button disabled={busy} onClick={() => act("cash")} className="w-full h-11 rounded-xl bg-gray-100 text-gray-800 font-semibold">
                    I will pay cash at the reception
                  </button>
                )}
              </div>
            )}
          </section>
        )}

        {/* Booking ki jaankari */}
        <section className="bg-white rounded-2xl border border-[#D5E7FB] p-5 text-sm space-y-1.5">
          <h3 className="font-semibold text-gray-900 mb-1">Your stay</h3>
          <p><span className="text-gray-500">Name:</span> {s.guestName}</p>
          <p><span className="text-gray-500">Room:</span> {s.roomType}{s.roomNumber ? ` · ${s.roomNumber}` : ""}</p>
          <p><span className="text-gray-500">Dates:</span> {shortDate(s.checkIn)} → {shortDate(s.checkOut)} ({s.nights} night{s.nights === 1 ? "" : "s"})</p>
          <p><span className="text-gray-500">Guests:</span> {s.adults} adult{s.adults === 1 ? "" : "s"}{s.children ? `, ${s.children} child${s.children === 1 ? "" : "ren"}` : ""}</p>
          <p><span className="text-gray-500">Estimated room cost:</span> <b>{inr(s.estimate)}</b></p>
          <p className="text-xs text-gray-500">Final bill at check-out (food, laundry etc. are added there).</p>
        </section>

        <p className="text-center text-xs text-gray-500">Save this page (bookmark or screenshot) to check your booking later.</p>

        <div className="flex gap-2">
          {s.hotel.phone && (
            <a href={`tel:${s.hotel.phone}`} className="flex-1 h-11 rounded-xl border bg-white flex items-center justify-center gap-2 text-[#1558B0] font-semibold">
              <Phone className="w-4 h-4" aria-hidden="true" /> Call hotel
            </a>
          )}
          {s.status === "PENDING" && (
            <button disabled={busy} onClick={cancel} className="flex-1 h-11 rounded-xl bg-red-50 text-red-600 font-semibold">
              Cancel request
            </button>
          )}
        </div>
      </div>
    </main>
  );
}
