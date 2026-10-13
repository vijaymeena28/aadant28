import type { Metadata } from "next";
import Link from "next/link";
import { PublicPage } from "@/components/landing/PublicPage";
import { PlansGrid } from "@/components/landing/PlansGrid";
import { BUSINESS } from "@/lib/business";
import { getPublicPlans, getWebsiteOffer } from "@/lib/plans";
import { OfferBanner } from "@/components/landing/OfferBanner";
import { platformFeePercent } from "@/lib/payments";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Pricing — Restaurant & Hotel Software Plans", alternates: { canonical: "/pricing" } };

export default async function PricingPage() {
  const [plans, hotelPlans, offer] = await Promise.all([getPublicPlans("RESTAURANT"), getPublicPlans("HOTEL"), getWebsiteOffer()]);

  return (
    <PublicPage banner={offer && <OfferBanner offer={offer} />} title="Pricing" intro="Simple subscriptions for restaurants and hotels. Every feature included, no setup fee.">
      <h2>Restaurant plans</h2>
      <PlansGrid plans={plans} />

      {hotelPlans.length > 0 && (
        <>
          <h2 className="!mt-14">Hotel plans</h2>
          <p>
            For hotels and guest houses — see <Link href="/hotel-software">hotel software</Link>. Hotel and restaurant are
            separate plans on the same login.
          </p>
          <PlansGrid plans={hotelPlans} hotel />
        </>
      )}

      <h2 className="!mt-14">How billing works</h2>
      <ul>
        <li>You pay for the plan in advance through Razorpay (UPI, cards or netbanking).</li>
        <li>Your plan is active from the moment the payment is confirmed, for the number of days shown on the plan.</li>
        <li>Plans do not renew automatically. You renew from your dashboard when you choose to.</li>
        <li>Prices are in Indian Rupees (INR).</li>
      </ul>

      <h2>Online payments from your guests</h2>
      <p>
        Taking payments from your guests is optional. If you use UPI to your own account or your own Razorpay account,
        {` ${BUSINESS.brand}`} charges nothing extra; Razorpay&apos;s own fees apply to Razorpay payments. If you use
        {` ${BUSINESS.brand}`} Payments, a platform fee of {platformFeePercent()}% per payment is deducted before the amount is settled to
        your bank account.
      </p>

      <p>
        See our <Link href="/refund-policy">Refund &amp; Cancellation Policy</Link> and{" "}
        <Link href="/terms">Terms &amp; Conditions</Link>.
      </p>
    </PublicPage>
  );
}
