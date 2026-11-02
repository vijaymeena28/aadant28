import type { Metadata } from "next";
import { PublicPage } from "@/components/landing/PublicPage";
import { BUSINESS } from "@/lib/business";

export const metadata: Metadata = { title: "Privacy Policy" };

export default function PrivacyPage() {
  const b = BUSINESS.brand;
  return (
    <PublicPage title="Privacy Policy" updated={BUSINESS.policiesUpdated}>
      <p>
        This Privacy Policy explains how {BUSINESS.legalName} (&ldquo;{b}&rdquo;, &ldquo;we&rdquo;) collects, uses and
        protects personal data when restaurants use our software and when their guests order through it. It is written
        in line with the Digital Personal Data Protection Act, 2023 and the Information Technology Act, 2000.
      </p>

      <h2>1. Data we collect</h2>
      <p><strong>From restaurant owners and staff:</strong></p>
      <ul>
        <li>Name, email address, phone number and password (stored only as a secure hash).</li>
        <li>Restaurant details such as name, address, GST number and menu.</li>
        <li>
          For {b} Payments: business, PAN and bank account details, which are sent to Razorpay for verification. We store
          only the last four digits of your bank account number.
        </li>
        <li>Razorpay API keys you enter, stored in encrypted form.</li>
      </ul>
      <p><strong>From restaurant guests:</strong></p>
      <ul>
        <li>Name and mobile number entered while ordering.</li>
        <li>Order details: items, amounts, table and time.</li>
      </ul>
      <p><strong>Automatically:</strong> a login cookie to keep you signed in, basic technical logs such as IP address used to prevent abuse, and on public pages the ad that brought you to us (see Cookies).</p>

      <h2>2. How we use data</h2>
      <ul>
        <li>To run the Service: take orders, send them to the kitchen, create bills and show order status.</li>
        <li>To process subscription payments and restaurant payments through Razorpay.</li>
        <li>To send order notifications you turn on.</li>
        <li>To secure the Service and prevent fraud and spam orders.</li>
        <li>To contact you about your account, billing or important changes.</li>
      </ul>
      <p>We do not sell personal data, and we do not use guest data for our own marketing.</p>

      <h2>3. Guest data and restaurants</h2>
      <p>
        Guest names and phone numbers are collected on behalf of the restaurant where the guest orders, and are visible
        only to that restaurant&apos;s staff. The restaurant decides how to use them and is responsible for doing so
        lawfully.
      </p>

      <h2>4. Sharing</h2>
      <ul>
        <li><strong>Razorpay</strong> — to process payments and verify linked bank accounts.</li>
        <li><strong>Meta Platforms</strong> — website visits, sign-ups and purchases (not dashboard data), to measure our ads.</li>
        <li><strong>Hosting and infrastructure providers</strong> — to store and serve data securely.</li>
        <li><strong>Authorities</strong> — when required by law.</li>
      </ul>
      <p>We do not store card or UPI PIN details; these are handled entirely by Razorpay or the guest&apos;s UPI app.</p>

      <h2>5. Security</h2>
      <p>
        Passwords are hashed, payment keys are encrypted, connections use HTTPS, and each restaurant can only access its
        own data. No system is perfectly secure, but we take reasonable measures to protect your data.
      </p>

      <h2>6. Retention</h2>
      <p>
        We keep account and order data while your account is active and as needed for legal, tax and accounting
        requirements. You can ask us to delete your account and data; some records may be retained where the law
        requires.
      </p>

      <h2>7. Your rights</h2>
      <p>
        You may ask to access, correct or delete your personal data, or withdraw consent, by emailing{" "}
        <a href={`mailto:${BUSINESS.email}`}>{BUSINESS.email}</a>. Guests may contact the restaurant or us.
      </p>

      <h2>8. Cookies</h2>
      <p>
        We use an essential cookie to keep you logged in. On our public website, sign-up and plan purchase pages we also
        use the Meta Pixel (by Meta Platforms) and a small cookie that remembers which ad or link brought you to us, so
        we can measure our advertising. These record page visits, sign-ups and purchases — never your dashboard data,
        your guests&apos; data or your passwords. They are not used on the dashboard or on guest ordering pages. You can
        block them in your browser settings or through Meta&apos;s ad preferences.
      </p>

      <h2>9. Changes</h2>
      <p>We may update this policy. The &ldquo;Last updated&rdquo; date at the top shows the latest version.</p>

      <h2>10. Grievance Officer</h2>
      <p>
        {BUSINESS.grievanceOfficer}
        <br />
        {BUSINESS.legalName}, {BUSINESS.addressLines.join(", ")}
        <br />
        Email: <a href={`mailto:${BUSINESS.email}`}>{BUSINESS.email}</a> · Phone:{" "}
        <a href={BUSINESS.phoneHref}>{BUSINESS.phone}</a>
      </p>
    </PublicPage>
  );
}
