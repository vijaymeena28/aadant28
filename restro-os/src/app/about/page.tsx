import type { Metadata } from "next";
import Link from "next/link";
import { PublicPage } from "@/components/landing/PublicPage";
import { BUSINESS } from "@/lib/business";

export const metadata: Metadata = { title: "About Us — Business Software from Jaipur",
  alternates: { canonical: "/about" },
  description: "About AADANT28 (Aadant 28), a Jaipur team building simple software for Indian restaurants, cafés, hotels and billiard clubs.",
};

export default function AboutPage() {
  return (
    <PublicPage
      title="About Us"
      intro={`${BUSINESS.brand} is restaurant management software built in Jaipur for cafés and restaurants across India.`}
    >
      <h2>What we do</h2>
      <p>
        {BUSINESS.brand} lets a restaurant take orders through QR codes on its tables. Guests scan the code, see the menu
        on their phone and place their order. The order appears instantly on the restaurant&apos;s dashboard and kitchen
        screen, and the restaurant can bill the table, print a GST invoice and collect payment — all from one place.
      </p>

      <h2>Who it is for</h2>
      <p>
        Independent restaurants, cafés, dhabas and food courts that want faster service without buying expensive
        hardware. {BUSINESS.brand} runs in a web browser on any phone, tablet or computer. Guests do not need to install
        an app.
      </p>

      <h2>What restaurants get</h2>
      <ul>
        <li>QR menu and table ordering</li>
        <li>Live orders with sound and phone alerts</li>
        <li>Kitchen order tickets (KOT)</li>
        <li>Billing with GST, discounts and service charge</li>
        <li>Online payments through UPI and Razorpay</li>
        <li>Staff logins with role-based access</li>
        <li>Customer records and visit history</li>
      </ul>
      <p>
        {BUSINESS.brand} is offered as a monthly subscription. See our <Link href="/pricing">pricing</Link> for current
        plans.
      </p>

      <h2>Where we are</h2>
      <p>
        {BUSINESS.legalName}
        <br />
        {BUSINESS.addressLines.join(", ")}
      </p>
      <p>
        Questions? <Link href="/contact">Contact us</Link> — we are happy to help you get set up.
      </p>
    </PublicPage>
  );
}
