import type { Metadata } from "next";
import Link from "next/link";
import { PublicPage } from "@/components/landing/PublicPage";
import { FaqSection } from "@/components/landing/FaqSection";

// Search ke liye alag page — "restaurant billing / POS software" dhoondhne walon ke liye
export const metadata: Metadata = {
  title: "Restaurant Billing & POS Software with GST and KOT",
  description:
    "AADANT28 (Aadant 28) restaurant billing software: GST bills with CGST/SGST, KOT to kitchen screen or Bluetooth printer, table and counter orders, split payment, parcel and delivery, daily sales reports. Works on phone, tablet and computer.",
  alternates: { canonical: "/restaurant-billing-software" },
  openGraph: {
    title: "Restaurant Billing & POS Software — AADANT28",
    description: "GST billing, KOT, table orders, split payment and daily reports for Indian restaurants and cafés.",
    url: "/restaurant-billing-software",
  },
};

const FAQS = [
  {
    q: "Can I make GST bills with AADANT28?",
    a: "Yes. Add your GSTIN and tax rates once. Every bill shows CGST and SGST separately, and you can print it, share it on WhatsApp or download a GST report in Excel at month end.",
  },
  {
    q: "Does the billing software print KOT for the kitchen?",
    a: "Yes. Every order becomes a KOT that shows on the kitchen screen and can print on a Bluetooth thermal printer. Extra rounds from the same table come as new KOTs on the same bill.",
  },
  {
    q: "Can one bill be paid by cash and UPI together?",
    a: "Yes. Split payment lets you settle one bill across cash, UPI and card, and the daily report shows each mode separately.",
  },
  {
    q: "Is it good for small restaurants and cafés?",
    a: "Yes. There is no hardware to buy — use the phone or tablet you already have. It suits cafés, dhabas, cloud kitchens, family restaurants and multi-branch chains.",
  },
];

export default function RestaurantBillingSoftwarePage() {
  return (
    <PublicPage
      title="Restaurant billing & POS software"
      intro="AADANT28 (Aadant 28) is billing and POS software for Indian restaurants and cafés — GST bills, KOT, table orders and daily reports in one app, on the phone or computer you already have."
    >
      <h2>Fast GST billing at the counter or the table</h2>
      <p>
        Take an order at the counter, or let guests order from the QR code on their table. When they are ready to leave,
        settle the whole table in one tap. The bill shows CGST and SGST separately, and you can print it or send it to the
        guest on WhatsApp.
      </p>
      <ul>
        <li>One bill per table, even when guests order in several rounds</li>
        <li>Split payment — cash, UPI and card on the same bill</li>
        <li>Parcel and delivery orders alongside dine-in</li>
        <li>Discounts, offers, happy hours and combos applied automatically</li>
      </ul>

      <h2>KOT straight to the kitchen</h2>
      <p>
        Every order turns into a kitchen ticket (KOT). It appears on the kitchen screen with a sound and can print on a
        Bluetooth thermal printer. A kitchen timer warns when an order is running late, so food goes out on time.
      </p>

      <h2>Reports your accountant will like</h2>
      <ul>
        <li>Daily sales report with cash / UPI / card totals</li>
        <li>GST report in Excel for filing</li>
        <li>Export for Tally</li>
        <li>Top dishes, slow hours and insights to plan stock and staff</li>
      </ul>

      <h2>Everything else a restaurant needs</h2>
      <p>
        Inventory, staff logins with roles, attendance and salary, customer records, loyalty memberships and multi-branch
        support are all included. See the full <Link href="/features">features guide</Link>, or read about{" "}
        <Link href="/qr-menu-ordering">QR menu ordering</Link>.
      </p>

      <h2>Get started today</h2>
      <p>
        <Link href="/register">Register your restaurant</Link>, add your menu and print your first bill in minutes. Every
        feature is in every plan — see <Link href="/pricing">pricing</Link> or <Link href="/contact">contact us</Link> for a
        demo.
      </p>

      <FaqSection faqs={FAQS} />
    </PublicPage>
  );
}
