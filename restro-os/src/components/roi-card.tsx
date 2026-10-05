import { Gift, QrCode, Repeat, Sparkles, Trash2, UserRoundCheck, type LucideIcon } from "lucide-react";
import type { RoiStats } from "@/lib/insights";

// "Is mahine AADANT28 ne kya kiya" — sirf naapne layak numbers, saaf naam ke saath
const inr = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;

export function RoiCard({ roi }: { roi: RoiStats }) {
  const wasteDiff = roi.wastagePrev - roi.wastage;
  const tiles: { icon: LucideIcon; tone: string; value: string; label: string; sub?: string }[] = [
    { icon: Repeat, tone: "bg-blue-50 text-blue-600", value: String(roi.repeatCustomers), label: "Repeat customers", sub: roi.repeatRevenue ? `${inr(roi.repeatRevenue)} from them` : "Came back 2+ times" },
    { icon: UserRoundCheck, tone: "bg-emerald-50 text-emerald-600", value: String(roi.recoveredCustomers), label: "Customers won back", sub: "Returned after 30+ days" },
    { icon: Sparkles, tone: "bg-amber-50 text-amber-600", value: String(roi.upsells), label: "Upsells accepted", sub: roi.upsellRevenue ? `${inr(roi.upsellRevenue)} extra on bills` : "From “Goes well with”" },
    { icon: QrCode, tone: "bg-indigo-50 text-indigo-600", value: String(roi.qrOrders), label: "Orders by guests via QR", sub: roi.qrRevenue ? `${inr(roi.qrRevenue)} · no waiter needed` : "No waiter needed" },
    { icon: Gift, tone: "bg-rose-50 text-rose-600", value: String(roi.rewardsRedeemed), label: "Loyalty rewards used", sub: "Stamp-card visits" },
    {
      icon: Trash2,
      tone: "bg-teal-50 text-teal-600",
      value: inr(roi.wastage),
      label: "Wastage this month",
      sub: roi.wastagePrev > 0 ? (wasteDiff > 0 ? `${inr(wasteDiff)} less than last month` : `${inr(-wasteDiff)} more than last month`) : "Recorded in Inventory",
    },
  ];

  return (
    <section className="bg-white rounded-xl border border-gray-200 p-5 sm:p-6 mb-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2 mb-4">
        <h2 className="font-semibold text-gray-900">What AADANT28 did for you in {roi.monthLabel}</h2>
        <span className="text-xs text-gray-500">{roi.totalOrders} orders this month</span>
      </div>
      {roi.totalOrders === 0 ? (
        <p className="text-sm text-gray-500">Collecting data — numbers appear as orders come in this month.</p>
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
          {tiles.map((t) => (
            <div key={t.label} className="rounded-xl border border-gray-100 bg-gray-50/60 p-3 sm:p-4">
              <div className="flex items-center gap-2">
                <span className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${t.tone}`}>
                  <t.icon className="w-4 h-4" aria-hidden="true" />
                </span>
                <span className="text-xs sm:text-sm text-gray-600 leading-tight">{t.label}</span>
              </div>
              <p className="mt-2 text-2xl font-bold text-gray-900">{t.value}</p>
              {t.sub && <p className="text-xs text-gray-500 mt-0.5">{t.sub}</p>}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
