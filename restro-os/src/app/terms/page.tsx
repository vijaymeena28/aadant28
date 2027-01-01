import type { Metadata } from "next";
import Link from "next/link";
import { PublicPage } from "@/components/landing/PublicPage";
import { BUSINESS } from "@/lib/business";
import { platformFeePercent } from "@/lib/payments";

export const metadata: Metadata = {
  title: "Terms & Conditions",
  description: "The terms for using AADANT28 software for restaurants, hotels, billiard clubs and gyms: accounts, plans, payments and responsibilities.",
  alternates: { canonical: "/terms" },
};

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
        {b} is software for restaurants, cafés, hotels, billiard clubs and gyms to manage orders, kitchen tickets,
        billing, bookings, check-ins, memberships, staff, customer records and online payments. We provide the
        technology only. We do not sell food, rooms or memberships, and we are not a party to any sale between a
        business and its customers.
      </p>

      <h2>2. Accounts</h2>
      <ul>
        <li>You must be at least 18 years old and authorised to act for the business you register.</li>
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

      <h2>4. Business responsibilities</h2>
      <ul>
        <li>You are responsible for your menu, prices, taxes (including GST), food quality, food safety licences (such as FSSAI) and service to your guests.</li>
        <li>You are responsible for the tax invoices you issue and for the accuracy of the GST number and tax rates you enter.</li>
        <li>You are responsible for handling guest complaints and refunds for food orders.</li>
        <li>You must use your customers&apos; data only to serve them and in line with applicable law, including the Digital Personal Data Protection Act, 2023 (see section 7).</li>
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

      <h2>7. Your data and your customers&apos; data</h2>
      <p>
        Your business data and your customer records belong to you. We process them only to provide the Service, as
        described in our <Link href="/privacy">Privacy Policy</Link>.
      </p>
      <p>
        For the personal data of your customers (for example guests, hotel guests and gym members), you are the
        &ldquo;Data Fiduciary&rdquo; under the Digital Personal Data Protection Act, 2023, and we act as your
        &ldquo;Data Processor&rdquo;. This means:
      </p>
      <ul>
        <li>You decide what customer data you collect and why. You must tell your customers how you use their data, get their consent where the law needs it (including a parent&apos;s consent for children), and answer their requests to see, correct or delete their data.</li>
        <li>We use your customers&apos; data only to run the Service for you and on your instructions, keep it secure, and do not use it for our own purposes.</li>
        <li>We will help you answer your customers&apos; requests, and will tell you without undue delay if a personal data breach affects your customers.</li>
        <li>When your account is closed, we delete your data within 30 days, except records the law requires us to keep (such as tax invoices) and backups, which are deleted automatically within 35 days. Ask us at <a href={`mailto:${BUSINESS.email}`}>{BUSINESS.email}</a> before closing if you want a copy of your data.</li>
      </ul>

      <h2>8. Service guarantee</h2>
      <p>
        We guarantee that the Service will remain available to you for the whole subscription period you have paid for.
        Short breaks for maintenance or technical problems can happen. We fix them quickly and plan maintenance outside
        peak business hours.
      </p>
      <p>
        If we fail to keep this guarantee, we will refund the fees for every full month left in your paid period to your
        original payment method within 7 business days. This applies if we stop the Service, stop a part of it you have
        paid for, or if the Service stays down for more than 3 days in a row because of our fault. Before closing the
        Service we will give you at least 30 days&apos; notice by email and let you download your data.
      </p>

      <h2>9. Limitation of liability</h2>
      <p>
        To the maximum extent permitted by law, we are not liable for indirect or consequential losses, including lost
        profits or lost orders. Our total liability for any claim is limited to the fees you paid for your current
        subscription period. This limit never reduces a refund due to you under section 8.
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
