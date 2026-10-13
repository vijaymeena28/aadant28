import type { Metadata } from "next";
import Link from "next/link";
import { PublicPage } from "@/components/landing/PublicPage";
import { FaqSection } from "@/components/landing/FaqSection";

// Search ke liye alag page — "QR code menu / table ordering" dhoondhne walon ke liye
export const metadata: Metadata = {
  title: "QR Code Menu & Table Ordering System for Restaurants",
  description:
    "AADANT28 (Aadant 28) QR menu: guests scan the table QR, see your menu in English or Hindi, order and pay by UPI from their phone — no app download. Orders reach the kitchen instantly.",
  alternates: { canonical: "/qr-menu-ordering" },
  openGraph: {
    title: "QR Code Menu & Table Ordering — AADANT28",
    description: "Guests scan, order and pay from their phone. No app download. Orders go straight to your kitchen.",
    url: "/qr-menu-ordering",
  },
};

const FAQS = [
  {
    q: "How does a QR code menu work?",
    a: "Each table gets its own QR code. The guest scans it with the phone camera, your menu opens in the browser, and the order they place goes straight to your counter and kitchen with the table number.",
  },
  {
    q: "Do guests need to install an app to order?",
    a: "No. The menu opens in any phone browser. Guests can order, call a waiter, ask for water or the bill, and pay — all without installing anything.",
  },
  {
    q: "Can guests pay online from the QR menu?",
    a: "Yes, if you turn it on. Guests can pay by UPI straight to your account, through your own Razorpay account, or through AADANT28 Payments. You can also keep pay-at-counter.",
  },
  {
    q: "Can I change prices or hide a dish without reprinting QR codes?",
    a: "Yes. The QR code stays the same. Change prices, mark a dish out of stock or add new dishes from your dashboard and guests see it at once.",
  },
];

export default function QrMenuOrderingPage() {
  return (
    <PublicPage
      title="QR code menu & table ordering"
      intro="With AADANT28 (Aadant 28), guests scan the QR on their table, browse your menu, order and pay from their own phone. No app to download, and the order reaches your kitchen in seconds."
    >
      <h2>How QR ordering works</h2>
      <ul>
        <li>Print a QR code for each table from your dashboard.</li>
        <li>The guest scans it — your menu opens with photos, prices and Chef&apos;s specials.</li>
        <li>They pick dishes, choose spice level, add notes and place the order.</li>
        <li>The order rings at the counter and shows on the kitchen screen with the table number.</li>
        <li>At the end, settle the table with one GST bill.</li>
      </ul>

      <h2>Why restaurants switch to a QR menu</h2>
      <ul>
        <li>Fewer waiters needed to take orders, and no mistakes in writing orders</li>
        <li>Guests order more rounds without waiting for staff</li>
        <li>Menu in English and हिंदी</li>
        <li>&quot;Goes well with&quot; suggestions and combos raise the average bill</li>
        <li>Guests can call a waiter, ask for water or the bill from the table</li>
        <li>Collect more Google reviews and Instagram followers after the meal</li>
      </ul>

      <h2>Payments your way</h2>
      <p>
        Let guests pay by UPI straight to your account, through your own Razorpay account, or through AADANT28 Payments —
        or keep pay-at-counter. Prepaid orders reach the kitchen only after the money does.
      </p>

      <h2>More than a menu</h2>
      <p>
        The QR menu is part of complete <Link href="/restaurant-billing-software">restaurant billing and POS software</Link>{" "}
        with KOT, GST billing, offers, loyalty, inventory and reports. Running a hotel? See{" "}
        <Link href="/hotel-software">hotel management software</Link> with room QR service.
      </p>

      <h2>Put your menu on every table tonight</h2>
      <p>
        <Link href="/register">Register your restaurant</Link>, add your menu and print the QR codes. See{" "}
        <Link href="/pricing">pricing</Link> or <Link href="/contact">contact us</Link> for help.
      </p>

      <FaqSection faqs={FAQS} />
    </PublicPage>
  );
}
