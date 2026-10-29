"use client";

import { useState } from "react";
import { Copy, PartyPopper } from "lucide-react";
import type { WebsiteOffer } from "@/lib/plan-pricing";

const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;
const day = (d: Date | string) => new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });

// Event offer ki patti (Diwali, Holi...) — admin → Coupons → "Show on website". Code pe tap = copy
export function OfferBanner({ offer }: { offer: WebsiteOffer }) {
  const [copied, setCopied] = useState(false);
  const off =
    offer.discountType === "PERCENT"
      ? `${offer.value}% off${offer.maxDiscount != null ? ` (up to ${inr(offer.maxDiscount)})` : ""}`
      : `${inr(offer.value)} off`;
  const who = offer.product === "RESTAURANT" ? " restaurant" : offer.product === "HOTEL" ? " hotel" : "";

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(offer.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Copy na ho toh code dikh hi raha hai
    }
  };

  return (
    <div className="bg-gradient-to-r from-orange-500 to-amber-500 text-white">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 text-sm text-center">
        <span className="font-semibold">
          <PartyPopper className="w-4 h-4 mr-1" aria-hidden="true" />
          {offer.title}:
        </span>
        <span>
          {off} on{who} plans
          {offer.endsAt && <> · till {day(offer.endsAt)}</>}
        </span>
        <button
          type="button"
          onClick={copy}
          className="inline-flex items-center gap-1.5 rounded-md bg-white/95 text-orange-700 font-mono font-bold tracking-wider px-2.5 py-0.5 hover:bg-white"
          aria-label={`Copy coupon code ${offer.code}`}
        >
          {copied ? "Copied!" : offer.code}
          {!copied && <Copy className="w-3.5 h-3.5" aria-hidden="true" />}
        </button>
      </div>
    </div>
  );
}
