import type { Metadata } from "next";
import Link from "next/link";
import { PublicPage } from "@/components/landing/PublicPage";
import { BUSINESS } from "@/lib/business";

export const metadata: Metadata = {
  title: "Refund & Cancellation Policy",
  description: "How cancellations and refunds work for AADANT28 subscriptions: when a refund applies, how to ask for it and how the money is returned.",
  alternates: { canonical: "/refund-policy" },
};

export default function RefundPolicyPage() {
  const b = BUSINESS.brand;
  return (
    <PublicPage title="Refund & Cancellation Policy" updated={BUSINESS.policiesUpdated}>
      <p>
        This policy covers payments made to {BUSINESS.legalName} for {b} subscriptions. Payments that guests make to a
        restaurant for food are covered in section 5.
      </p>

      <h2>1. Cancellation</h2>
      <ul>
        <li>Subscriptions are prepaid for a fixed period and do not renew automatically, so there is nothing to cancel to stop future charges.</li>
        <li>If you stop using {b}, your plan stays active until the end of the period you paid for.</li>
        <li>To close your account, email <a href={`mailto:${BUSINESS.email}`}>{BUSINESS.email}</a> from your registered email address.</li>
      </ul>

      <h2>2. Refunds on subscriptions</h2>
      <ul>
        <li>
          <strong>First purchase:</strong> if you are not satisfied, request a refund within 7 days of your first
          subscription payment and we will refund the full amount.
        </li>
        <li>
          <strong>Duplicate or wrong charges:</strong> if you were charged twice or charged the wrong amount, we refund the
          extra amount in full.
        </li>
        <li>
          <strong>Payment deducted but plan not activated:</strong> if money was deducted and your plan did not activate,
          we will either activate the plan or refund the amount in full.
        </li>
        <li>
          <strong>If we cannot provide the Service:</strong> if we stop the Service, or it stays down for more than 3 days
          in a row because of our fault, before your paid period ends, we refund the fees for every full month left, as
          set out in section 8 of our <Link href="/terms">Terms &amp; Conditions</Link>.
        </li>
        <li>Apart from the cases above, fees for a period that has already started are not refundable, including for unused days.</li>
      </ul>

      <h2>3. How to request a refund</h2>
      <p>
        Email <a href={`mailto:${BUSINESS.email}`}>{BUSINESS.email}</a> or call <a href={BUSINESS.phoneHref}>{BUSINESS.phone}</a>{" "}
        with your registered email address, the payment date, the amount and the Razorpay payment ID if you have it. We
        respond within 2 business days.
      </p>

      <h2>4. Refund timeline</h2>
      <p>
        Approved refunds are processed within 5–7 business days to the original payment method (UPI, card or bank
        account) through Razorpay. Your bank may take a few additional days to show the credit.
      </p>

      <h2>5. Payments made by guests to restaurants</h2>
      <p>
        When a guest pays a restaurant for food using {b} (by UPI, the restaurant&apos;s Razorpay account, or {b}{" "}
        Payments), the payment is made to that restaurant. Requests to cancel an order or refund a food payment must be
        made to the restaurant, which decides and issues the refund. {b} will help restaurants trace payments where
        needed.
      </p>

      <h2>6. Contact</h2>
      <p>
        {BUSINESS.legalName}, {BUSINESS.addressLines.join(", ")}
        <br />
        Email: <a href={`mailto:${BUSINESS.email}`}>{BUSINESS.email}</a> · Phone:{" "}
        <a href={BUSINESS.phoneHref}>{BUSINESS.phone}</a>
      </p>
    </PublicPage>
  );
}
