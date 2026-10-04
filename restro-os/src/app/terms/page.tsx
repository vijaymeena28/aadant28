import type { Metadata } from "next";
import Link from "next/link";
import { PublicPage } from "@/components/landing/PublicPage";
import { BUSINESS } from "@/lib/business";
import { platformFeePercent } from "@/lib/payments";

export const metadata: Metadata = { title: `Terms & Conditions — ${BUSINESS.brand}` };

export default function TermsPage() {
  const b = BUSINESS.brand;
  return (
    <PublicPage title="Terms & Conditions" updated={BUSINESS.policiesUpdated}>
      <p>
        These Terms &amp; Conditions (&ldquo;Terms&rdquo;) govern your use of the {b} website and software (the
        &ldquo;Service&rdquo;), operated by {BUSINESS.legalName}, {BUSINESS.addressLines.join(", ")} (&ldquo;we&rdquo;,
        &ldquo;us&rdquo;). By creating an account or using the Service, you agree to these Terms.
      </p>

      <h2>1. The Service</h2>
      <p>
        {b} is software for restaurants and cafés to manage QR table ordering, kitchen tickets, billing, staff, customer
        records and online payments. We provide the technology only. We do not prepare, sell or deliver food, and we are
        not a party to any sale between a restaurant and its guests.
      </p>

      <h2>2. Accounts</h2>
      <ul>
        <li>You must be at least 18 years old and authorised to act for the restaurant you register.</li>
        <li>You must give accurate information and keep your password safe. You are responsible for all activity under your account and your staff accounts.</li>
        <li>Tell us immediately at <a href={`mailto:${BUSINESS.email}`}>{BUSINESS.email}</a> if you suspect unauthorised use.</li>
      </ul>

      <h2>3. Subscription and payment</h2>
      <ul>
        <li>Access to the Service requires a paid subscription as listed on our <Link href="/pricing">pricing page</Link>.</li>
        <li>Subscription fees are paid in advance through Razorpay and are valid for the period shown on the plan.</li>
        <li>Plans do not renew automatically.</li>
        <li>We may change prices for future periods with at least 15 days&apos; notice. Changes never affect a period you have already paid for.</li>
        <li>Refunds are governed by our <Link href="/refund-policy">Refund &amp; Cancellation Policy</Link>.</li>
      </ul>

      <h2>4. Restaurant responsibilities</h2>
      <ul>
        <li>You are responsible for your menu, prices, taxes (including GST), food quality, food safety licences (such as FSSAI) and service to your guests.</li>
        <li>You are responsible for the tax invoices you issue and for the accuracy of the GST number and tax rates you enter.</li>
        <li>You are responsible for handling guest complaints and refunds for food orders.</li>
        <li>You must use guest data (names and phone numbers) only to serve those guests and in line with applicable law.</li>
      </ul>

      <h2>5. Online payments from guests</h2>
      <ul>
        <li>Payments by UPI go directly to the UPI ID you provide. You are responsible for confirming that each payment was received.</li>
        <li>Payments through your own Razorpay account are subject to your agreement with Razorpay.</li>
        <li>
          Payments through {b} Payments are processed by Razorpay Software Private Limited and settled directly to your
          linked bank account after deduction of a {platformFeePercent()}% platform fee. Settlement timelines are set by Razorpay. Your use of
          this option is also subject to Razorpay&apos;s terms and verification (KYC).
        </li>
      </ul>

      <h2>6. Acceptable use</h2>
      <p>You agree not to misuse the Service, including by:</p>
      <ul>
        <li>attempting to access other restaurants&apos; data or bypass security;</li>
        <li>placing fake or automated orders, or overloading the Service;</li>
        <li>using the Service for any unlawful business or content.</li>
      </ul>

      <h2>7. Your data</h2>
      <p>
        Your menu, orders, bills and customer records belong to you. We process them only to provide the Service, as
        described in our <Link href="/privacy">Privacy Policy</Link>.
      </p>

      <h2>8. Availability</h2>
      <p>
        We work to keep the Service available at all times but do not guarantee it will be uninterrupted or error-free.
        We may carry out maintenance and will try to schedule it outside peak restaurant hours.
      </p>

      <h2>9. Limitation of liability</h2>
      <p>
        To the maximum extent permitted by law, we are not liable for indirect or consequential losses, including lost
        profits or lost orders. Our total liability for any claim is limited to the subscription fees you paid us in the
        three months before the claim.
      </p>

      <h2>10. Suspension and termination</h2>
      <p>
        You may stop using the Service at any time. We may suspend or close accounts that break these Terms or do not pay
        subscription fees, after notice where reasonably possible.
      </p>

      <h2>11. Governing law</h2>
      <p>
        These Terms are governed by the laws of India. Courts at {BUSINESS.jurisdiction} have exclusive jurisdiction over
        any dispute.
      </p>

      <h2>12. Contact</h2>
      <p>
        {BUSINESS.legalName}, {BUSINESS.addressLines.join(", ")}
        <br />
        Email: <a href={`mailto:${BUSINESS.email}`}>{BUSINESS.email}</a> · Phone:{" "}
        <a href={BUSINESS.phoneHref}>{BUSINESS.phone}</a>
      </p>
    </PublicPage>
  );
}
