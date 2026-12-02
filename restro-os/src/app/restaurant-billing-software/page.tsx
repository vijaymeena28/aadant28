import type { Metadata } from "next";
import Link from "next/link";
import { PublicPage } from "@/components/landing/PublicPage";
import { FaqSection } from "@/components/landing/FaqSection";

// Search ke liye alag page — "restaurant billing / POS software" dhoondhne walon ke liye
export const metadata: Metadata = {
  title: "Restaurant Billing Software with GST, KOT & QR Menu",
  description:
    "AADANT28 restaurant billing software for India: GST bills, KOT to kitchen screen or printer, table and parcel orders, split payment, offline billing and daily reports.",
  alternates: { canonical: "/restaurant-billing-software" },
  openGraph: {
    title: "Restaurant Billing Software for India — AADANT28",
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
  {
    q: "Does the billing software work without internet?",
    a: "Yes. If the internet goes, you can still take orders and print the KOT and bill. The orders are saved on the device and sent to the server by themselves when the internet is back.",
  },
  {
    q: "Which printer can I use for bills?",
    a: "A Bluetooth thermal printer in 80mm or 58mm size works for both KOT and bills. You can also skip printing and send the bill to the guest as a WhatsApp link.",
  },
  {
    q: "Can I use it on my phone and my computer?",
    a: "Yes. It runs on any phone, tablet or computer with a browser — Android, iPhone, Windows or Mac — and one account works on all of them at the same time.",
  },
  {
    q: "Can I export my billing data for my accountant?",
    a: "Yes. Download the GST report in Excel, export for Tally, and download your data whenever you need it.",
  },
];

export default function RestaurantBillingSoftwarePage() {
  return (
    <PublicPage
      title="Restaurant billing software"
      intro="AADANT28 (Aadant 28) is restaurant billing software for Indian restaurants, cafés, dhabas and cloud kitchens — GST bills, KOT, table orders and daily reports in one app, on the phone or computer you already have."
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

      <h2>How billing works, step by step</h2>
      <ul>
        <li>Pick the table, or choose parcel or delivery.</li>
        <li>Tap the dishes, with sizes, add-ons and notes.</li>
        <li>The KOT goes to the kitchen screen or printer by itself.</li>
        <li>When the guests are done, settle the bill by cash, UPI or card.</li>
        <li>Print the bill on an 80mm or 58mm printer, or send it as a WhatsApp link.</li>
      </ul>

      <h2>KOT straight to the kitchen</h2>
      <p>
        Every order turns into a kitchen ticket (KOT). It appears on the kitchen screen with a sound and can print on a
        Bluetooth thermal printer. A kitchen timer warns when an order is running late, so food goes out on time. Read
        more about <Link href="/kot-software">KOT software and the kitchen screen</Link>.
      </p>

      <h2>Billing that does not stop when the internet does</h2>
      <p>
        If the internet goes, keep billing as usual. A bar on top shows how many orders are saved on the device, and they
        are sent to the server by themselves when the connection is back. No order is lost or added twice.
      </p>

      <h2>Bill from your phone, tablet or computer</h2>
      <p>
        There is no billing machine to buy. The same account works on Android, iPhone, Windows and Mac, and you can
        install it like an app. See the <Link href="/restaurant-billing-app">restaurant billing app</Link> and the full{" "}
        <Link href="/restaurant-pos-software">restaurant POS software</Link>.
      </p>

      <h2>Who uses AADANT28 for billing</h2>
      <ul>
        <li>Family restaurants and fine dining — table billing with several rounds on one bill</li>
        <li>
          Cafés and bakeries — quick counter billing, see <Link href="/cafe-billing-software">café billing software</Link>
        </li>
        <li>Dhabas and quick-service counters — fast bills with a small thermal printer</li>
        <li>Cloud kitchens — parcel and delivery orders with their own KOT</li>
        <li>Chains — several branches in one account</li>
      </ul>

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
        <Link href="/register?b=restaurant">Register your restaurant</Link>, add your menu and print your first bill in minutes. Every
        feature is in every plan — see <Link href="/pricing">pricing</Link> or <Link href="/contact">contact us</Link> for a
        demo.
      </p>

      <FaqSection faqs={FAQS} />
    </PublicPage>
  );
}
