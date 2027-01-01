import type { Metadata } from "next";
import { PublicPage } from "@/components/landing/PublicPage";
import { CookieChoiceButton } from "@/components/cookie-choice-button";
import { BUSINESS } from "@/lib/business";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "How AADANT28 collects, uses, stores and protects personal data in its restaurant, hotel, billiard and gym software, and how to ask for a change or deletion.",
  alternates: { canonical: "/privacy" },
};

// DPDP Act 2023 + DPDP Rules 2025 ke hisaab se (chaaron app: restaurant, hotel, billiard, gym). Text badle toh
// BUSINESS.policiesUpdated bhi badlo — sign-up pe di gayi marzi isi tareekh se judti hai (audit log SIGNUP_CONSENT)
export default function PrivacyPage() {
  const b = BUSINESS.brand;
  const mail = <a href={`mailto:${BUSINESS.email}`}>{BUSINESS.email}</a>;
  return (
    <PublicPage title="Privacy Policy" updated={BUSINESS.policiesUpdated}>
      <p>
        This Privacy Policy explains how {BUSINESS.legalName} (&ldquo;{b}&rdquo;, &ldquo;we&rdquo;, &ldquo;us&rdquo;)
        collects, uses, shares and protects personal data in the {b} software for restaurants, cafés, hotels, billiard
        clubs and gyms (the &ldquo;Service&rdquo;) and on our website. It is written in line with the Digital Personal
        Data Protection Act, 2023 and the Digital Personal Data Protection Rules, 2025 (together, &ldquo;DPDP
        law&rdquo;) and the Information Technology Act, 2000.
      </p>

      <h2>1. Who is responsible for your data</h2>
      <ul>
        <li>
          <strong>Business owners, their staff, our sales partners and website visitors:</strong> {b} decides why and
          how this data is used, so we are the &ldquo;Data Fiduciary&rdquo; under DPDP law.
        </li>
        <li>
          <strong>Customers of a business</strong> (restaurant and billiard guests, hotel guests, gym members): the
          business they visit decides why and how their data is used and is the Data Fiduciary. {b} only stores and
          processes this data for that business to run its software, as its &ldquo;Data Processor&rdquo;.
        </li>
      </ul>

      <h2>2. Data we collect</h2>
      <p><strong>Business owners and staff:</strong></p>
      <ul>
        <li>Name, email address, mobile number, and password (stored only as a secure hash, never in readable form).</li>
        <li>Business details such as name, address, GST number, menus, rooms, plans and prices.</li>
        <li>
          For {b} Payments: business, PAN and bank account details, which are sent to Razorpay for verification. We store
          only the last four digits of the bank account number. Razorpay keys you enter are stored encrypted.
        </li>
        <li>The plans you buy and their payment records.</li>
      </ul>
      <p><strong>Customers of a business (entered by the customer or by the business):</strong></p>
      <ul>
        <li>Restaurant and billiard guests: name, mobile number, orders, bills, loyalty stamps and feedback.</li>
        <li>
          Hotel guests: name, mobile number, email, address, ID type and number, ID photo, details of guests staying
          with them, stay and bill details, and for foreign guests the details the law requires (Form C).
        </li>
        <li>Gym members: name, mobile number, photo (if added), plan, payments and attendance.</li>
      </ul>
      <p><strong>Sales partners:</strong> name, mobile number, email, and PAN and bank details for paying commission.</p>
      <p>
        <strong>Automatically:</strong> a login cookie that keeps you signed in, technical logs such as IP address that
        we use to keep the Service secure, and on our public website the ad or link that brought you to us. The Meta
        Pixel is used only if you allow it (see section 9).
      </p>

      <h2>3. Why we use data</h2>
      <ul>
        <li>To run the Service: orders, kitchen tickets, bills, bookings, check-ins, memberships, staff and reports.</li>
        <li>To take subscription payments and, where a business uses them, its online payments through Razorpay.</li>
        <li>To send emails and notifications you ask for, such as sign-up codes, bills and alerts.</li>
        <li>To keep the Service secure, and to prevent fraud, fake sign-ups and spam orders.</li>
        <li>To contact you about your account, payments or important changes, and to answer your questions.</li>
        <li>To keep records that the law requires, such as GST invoices and the hotel guest register.</li>
        <li>On our public website, and only if you allow it, to measure which ads bring visitors.</li>
      </ul>
      <p>
        We use your data on the basis of your consent, which you give when you sign up or place an order, or where the
        law allows it without consent, for example to keep records that the law requires. We do not sell personal
        data, and we never use the data of a business&apos;s customers for our own marketing.
      </p>

      <h2>4. Who we share data with</h2>
      <ul>
        <li><strong>Razorpay</strong>: to process payments and verify bank accounts for payouts.</li>
        <li><strong>Vercel</strong>: hosts the Service and stores files such as photos.</li>
        <li><strong>Neon</strong>: hosts our database.</li>
        <li><strong>Resend</strong>: sends our emails, such as sign-up codes.</li>
        <li><strong>Meta Platforms</strong>: only if you allow the Meta Pixel on our public website (see section 9).</li>
        <li><strong>YouTube</strong>: plays our training videos in its privacy-enhanced mode.</li>
        <li><strong>Authorities</strong>: only when the law requires it.</li>
      </ul>
      <p>
        These providers use the data only to provide their service to us. Card details and UPI PINs are never stored by
        us; they are handled by Razorpay or the customer&apos;s UPI app.
      </p>

      <h2>5. Where your data is stored</h2>
      <p>
        Our servers and database are in Singapore, and some files are stored by our hosting provider, which may be
        outside India. We only use providers that protect data to a standard we would apply ourselves, and we follow any
        limits the Government of India sets on transfers outside India.
      </p>

      <h2>6. How we protect data</h2>
      <ul>
        <li>All connections use HTTPS. Passwords are hashed. Payment keys and hotel guest ID photos are encrypted.</li>
        <li>Each business can see only its own data, and staff see only what their role and branch allow.</li>
        <li>Our admin panel needs a password and a code sent by email, and admin actions are recorded.</li>
        <li>We take regular backups, watch for errors and unusual activity, and limit repeated login attempts.</li>
      </ul>
      <p>
        No system is perfectly secure. If a personal data breach happens, we will inform the people affected and the
        Data Protection Board of India as DPDP law requires, and tell affected businesses so they can inform their
        customers.
      </p>

      <h2>7. How long we keep data</h2>
      <ul>
        <li>Account and business data: while the account is open. After an account is closed, we delete it within 30 days, except the records below.</li>
        <li>Bills and tax invoices: for as long as GST law requires (at present at least 72 months after the yearly GST return is due).</li>
        <li>Hotel guest ID photos: deleted 30 days after check-out. The guest&apos;s name and ID number stay in the hotel&apos;s guest register as the law requires.</li>
        <li>Security and admin logs: up to 1 year. The record of the consent you gave at sign-up is kept while your account is open.</li>
        <li>Backups: up to 35 days, after which they are deleted automatically.</li>
      </ul>

      <h2>8. Your rights</h2>
      <p>Under DPDP law you have the right to:</p>
      <ul>
        <li>get a summary of the personal data we hold about you and how we use it;</li>
        <li>have your data corrected, completed or updated;</li>
        <li>have your data erased, unless the law requires us to keep it;</li>
        <li>withdraw your consent at any time (this does not affect what was done before you withdrew it);</li>
        <li>nominate another person to use these rights if you die or cannot act yourself;</li>
        <li>have your complaint heard by our Grievance Officer (section 11).</li>
      </ul>
      <p>
        To use any of these rights, email {mail} from the email address of your account. We may ask you to confirm who
        you are, and we will reply within 30 days. If you are a customer of a business that uses {b}, please contact
        that business first; we will help the business answer you.
      </p>

      <h2 id="cookies">9. Cookies and the Meta Pixel</h2>
      <ul>
        <li><strong>Login cookie</strong> (always on): keeps you signed in. The Service cannot work without it.</li>
        <li><strong>Ad source cookie</strong> (public website): remembers which ad or link brought you to us, for up to 30 days. It holds only the name of the ad source, not who you are.</li>
        <li>
          <strong>Meta Pixel</strong> (only if you allow it): on our public website, sign-up and plan purchase pages, it
          tells Meta about visits, sign-ups and purchases so we can measure our ads. It is never used on the dashboard
          or on the pages a business&apos;s customers use, and it never receives dashboard data, customer data or
          passwords. We ask before turning it on and remember your choice for 6 months.
        </li>
      </ul>
      <CookieChoiceButton />

      <h2>10. Children</h2>
      <p>
        The Service is for businesses, and account holders must be at least 18 years old. A business that collects data
        of children (for example a gym member under 18) must get a parent&apos;s or guardian&apos;s consent as DPDP law
        requires.
      </p>

      <h2>11. Grievance Officer</h2>
      <p>
        {BUSINESS.grievanceOfficer}
        <br />
        {BUSINESS.legalName}, {BUSINESS.addressLines.join(", ")}
        <br />
        Email: {mail} · Phone: <a href={BUSINESS.phoneHref}>{BUSINESS.phone}</a>
      </p>
      <p>
        If you are not satisfied with our reply, you may complain to the Data Protection Board of India after you have
        used this grievance process.
      </p>

      <h2>12. Changes to this policy</h2>
      <p>
        We may update this policy. The &ldquo;Last updated&rdquo; date at the top shows the latest version. If a change
        affects how we use your data, we will tell you by email or in the app before it takes effect.
      </p>
    </PublicPage>
  );
}
