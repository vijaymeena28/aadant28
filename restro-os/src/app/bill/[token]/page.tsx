import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { paymentLabel } from "@/lib/invoice-payments";
import { PrintButton } from "./print-button";
import { FeedbackCard } from "@/components/FeedbackCard";
import { TipCard } from "@/components/TipCard";
import { tipTarget } from "@/lib/tips";
import QRCode from "qrcode";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Your bill", robots: { index: false, follow: false } };

const money = (n: unknown) => `₹${Number(n ?? 0).toFixed(2)}`;

// Customer ka bill — WhatsApp link se khulta hai (lamba random code, login nahi)
export default async function SharedBillPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[A-Za-z0-9_-]{20,40}$/.test(token)) notFound();

  const inv = await db.invoice.findFirst({
    where: { shareToken: token },
    include: {
      restaurant: { select: { logo: true, phone: true, city: true } },
      session: {
        select: {
          orders: {
            where: { status: { notIn: ["CANCELLED", "AWAITING_PAYMENT"] } },
            orderBy: { createdAt: "asc" },
            select: { items: { select: { itemName: true, variantName: true, quantity: true, totalPrice: true, comboParts: true, addons: { select: { addonName: true } } } } },
          },
        },
      },
    },
  });
  if (!inv) notFound();

  const items = inv.session.orders.flatMap((o) => o.items);
  // Tip — order lene wale waiter ka UPI (ya restaurant ka common); kuch na ho toh card nahi
  const tip = await tipTarget(inv.restaurantId, inv.sessionId);
  const tipQr = tip ? await QRCode.toDataURL(`upi://pay?pa=${tip.upiId}&pn=${encodeURIComponent(tip.name)}&cu=INR&tn=Tip`, { width: 240, margin: 1 }) : null;
  const date = inv.paidAt ?? inv.createdAt;

  return (
    <main className="min-h-screen bg-[#F6FAFF] py-6 px-4 print:bg-white print:p-0">
      <div className="max-w-md mx-auto bg-white rounded-2xl border border-[#E3EDF7] shadow-sm p-5 sm:p-6 print:border-0 print:shadow-none">
        <div className="text-center">
          {inv.restaurant.logo && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={inv.restaurant.logo} alt="" className="w-14 h-14 rounded-full object-cover mx-auto mb-2" />
          )}
          <h1 className="text-xl font-bold text-gray-900">{inv.restaurantName}</h1>
          {inv.restaurantAddr && <p className="text-xs text-gray-500">{inv.restaurantAddr}</p>}
          {inv.restaurant.phone && <p className="text-xs text-gray-500">Ph: {inv.restaurant.phone}</p>}
          {inv.restaurantGst && <p className="text-xs text-gray-500">GSTIN: {inv.restaurantGst}</p>}
        </div>

        <div className="mt-4 flex justify-between text-sm border-y border-dashed py-2">
          <div>
            <p className="font-semibold">Bill {inv.invoiceNumber}</p>
            {inv.tableLabel && <p className="text-gray-500">Table {inv.tableLabel}</p>}
          </div>
          <div className="text-right text-gray-500">
            <p>{date.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" })}</p>
            <p>{date.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" })}</p>
          </div>
        </div>

        <ul className="py-3 space-y-1.5 text-sm">
          {items.map((i, k) => (
            <li key={k}>
              <div className="flex justify-between gap-3">
                <span>
                  {i.quantity}× {i.itemName}
                  {i.variantName ? ` (${i.variantName})` : ""}
                </span>
                <span>{money(i.totalPrice)}</span>
              </div>
              {i.comboParts && <p className="text-xs text-gray-500 ml-5">{i.comboParts}</p>}
              {i.addons.length > 0 && <p className="text-xs text-gray-500 ml-5">+ {i.addons.map((a) => a.addonName).join(", ")}</p>}
            </li>
          ))}
        </ul>

        <div className="border-t border-dashed pt-3 space-y-1 text-sm">
          <div className="flex justify-between"><span className="text-gray-500">Subtotal</span><span>{money(inv.subtotal)}</span></div>
          {Number(inv.discount) > 0 && <div className="flex justify-between text-green-700"><span>Discount</span><span>−{money(inv.discount)}</span></div>}
          {Number(inv.serviceCharge) > 0 && <div className="flex justify-between"><span className="text-gray-500">Service charge</span><span>{money(inv.serviceCharge)}</span></div>}
          {Number(inv.taxAmount) > 0 && (
            <>
              <div className="flex justify-between"><span className="text-gray-500">CGST ({Number(inv.taxPercent) / 2}%)</span><span>{money(Number(inv.taxAmount) / 2)}</span></div>
              <div className="flex justify-between"><span className="text-gray-500">SGST ({Number(inv.taxPercent) / 2}%)</span><span>{money(Number(inv.taxAmount) / 2)}</span></div>
            </>
          )}
          <div className="flex justify-between text-lg font-bold pt-2 border-t mt-2"><span>Total</span><span>{money(inv.total)}</span></div>
          <p className="text-xs text-gray-500 text-right">
            {inv.paymentStatus === "PAID" ? `Paid${inv.paymentMethod ? ` · ${paymentLabel(inv)}` : ""}` : "Payment pending"}
          </p>
        </div>

        <p className="text-center text-sm text-gray-600 mt-5">Thank you for visiting! 🙏</p>
        <PrintButton />
        <p className="text-center text-[11px] text-gray-400 mt-3 print:hidden">Billing by AADANT28</p>
      </div>
      {/* Khane ke baad rating — achhi ho toh Google, buri ho toh sirf owner ko */}
      <div className="max-w-md mx-auto mt-4 space-y-4">
        {tip && tipQr && <TipCard name={tip.name} upiId={tip.upiId} team={tip.team} qr={tipQr} />}
        <FeedbackCard endpoint="/api/public/feedback" token={token} placeName={inv.restaurantName} />
      </div>
    </main>
  );
}
