import type { Metadata } from "next";
import Link from "next/link";
import { PublicPage } from "@/components/landing/PublicPage";
import { PlansGrid } from "@/components/landing/PlansGrid";
import { BUSINESS } from "@/lib/business";
import { getPublicPlans, getWebsiteOffer } from "@/lib/plans";
import { OfferBanner } from "@/components/landing/OfferBanner";
import { platformFeePercent } from "@/lib/payments";

// 5 min cache — admin plan / coupon badle toh revalidatePublicPages() turant naya banata hai
export const revalidate = 300;
export const metadata: Metadata = { title: "Pricing — Restaurant, Hotel, Billiard & Gym Software Plans",
  description: "AADANT28 plans for restaurant, hotel, billiard club and gym software. All features included, pay monthly or yearly, no setup fee, taxes included.",
  alternates: { canonical: "/pricing" } };

export default async function PricingPage() {
  const [plans, hotelPlans, billiardPlans, gymPlans, offer] = await Promise.all([
    getPublicPlans("RESTAURANT"),
    getPublicPlans("HOTEL"),
    getPublicPlans("BILLIARD"),
    getPublicPlans("GYM"),
    getWebsiteOffer(),
  ]);

  return (
    <PublicPage banner={offer && <OfferBanner offer={offer} />} title="Pricing" intro="Simple subscriptions for restaurants, hotels, billiard clubs and gyms. Every feature included, no setup fee.">
      <h2>Restaurant plans</h2>
      <PlansGrid plans={plans} />

      {hotelPlans.length > 0 && (
        <>
          <h2 className="!mt-14">Hotel plans</h2>
          <p>
            For hotels and guest houses — see <Link href="/hotel-software">hotel software</Link>. Hotel and restaurant are
            separate plans on the same login.
          </p>
          <PlansGrid plans={hotelPlans} business="hotel" />
        </>
      )}

      {billiardPlans.length > 0 && (
        <>
          <h2 className="!mt-14">Billiard plans</h2>
          <p>
            For snooker, pool and carom clubs — see <Link href="/billiard-software">billiard software</Link>. Billiard is a
            separate plan on the same login.
          </p>
          <PlansGrid plans={billiardPlans} business="billiard" />
        </>
      )}

      {gymPlans.length > 0 && (
        <>
          <h2 className="!mt-14">Gym plans</h2>
          <p>
            For gyms and fitness centres — see <Link href="/gym-software">gym software</Link>. Gym is a separate plan on the same
            login.
          </p>
          <PlansGrid plans={gymPlans} business="gym" />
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
