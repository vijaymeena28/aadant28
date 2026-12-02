import type { Metadata } from "next";
import Link from "next/link";
import { PublicPage } from "@/components/landing/PublicPage";
import { FaqSection } from "@/components/landing/FaqSection";

// Search ke liye alag page — "cafe billing software / cafe POS" dhoondhne walon ke liye
export const metadata: Metadata = {
  title: "Café Billing Software & POS — QR Menu, KOT, GST Bills",
  description:
    "AADANT28 café billing software: quick counter billing, QR menu on every table, KOT to the kitchen, combos, happy hours, stamp cards and GST bills.",
  alternates: { canonical: "/cafe-billing-software" },
  openGraph: {
    title: "Café Billing Software & POS — AADANT28",
    description: "Fast counter billing, QR menu, combos, happy hours and stamp cards for cafés, bakeries and coffee shops.",
    url: "/cafe-billing-software",
  },
};

const FAQS = [
  {
    q: "Is AADANT28 good for a small café?",
    a: "Yes. There is no hardware to buy — one phone or tablet at the counter is enough to start. It suits cafés, coffee shops, bakeries, juice bars, dhabas and cloud kitchens.",
  },
  {
    q: "Can customers order from their table in a café?",
    a: "Yes. Put a QR code on each table. Guests scan it, see your menu with photos and prices, and place the order from their own phone. They don't need to install anything.",
  },
  {
    q: "Can I run happy hours and combo offers?",
    a: "Yes. Set an offer or a happy hour once and it is applied by itself at the right time. Combos and \"goes well with\" suggestions help raise the average bill.",
  },
  {
    q: "Does it have a loyalty card for regular customers?",
    a: "Yes. You can run a stamp card and membership levels, and the menu greets returning guests and shows their usual order.",
  },
  {
    q: "Can I take parcel and delivery orders?",
    a: "Yes. Parcel and delivery orders run alongside dine-in on the same screen, each with its own KOT and bill.",
  },
];

export default function CafeBillingSoftwarePage() {
  return (
    <PublicPage
      title="Café billing software"
      intro="AADANT28 (Aadant 28) is billing and POS software for cafés, coffee shops and bakeries. Bill fast at the counter, let guests order from a QR menu on the table, and bring regulars back with offers and stamp cards."
    >
      <h2>Fast billing for a busy counter</h2>
      <p>
        A café counter moves quickly. Tap the items, choose the size and add-ons, take the payment and hand over the
        bill. Each order goes to the kitchen or the barista as a KOT, on a screen or a thermal printer.
      </p>
      <ul>
        <li>Sizes and add-ons on every item — regular or large, extra shot, extra cheese</li>
        <li>Cash, UPI and card, or a split across them</li>
        <li>Print the bill, or send it on WhatsApp</li>
        <li>GST bill with CGST and SGST shown separately</li>
      </ul>

      <h2>A QR menu on every table</h2>
      <p>
        Guests scan the QR code, browse your menu with photos and order from their own phone. They can order a second
        round without waiting for staff, and it all goes on one bill. See how{" "}
        <Link href="/qr-menu-ordering">QR menu ordering</Link> works.
      </p>

      <h2>Bring your regulars back</h2>
      <ul>
        <li>Stamp card — each visit adds a stamp, and enough stamps give a reward you choose</li>
        <li>Silver, Gold and Platinum membership levels with an automatic discount</li>
        <li>Happy hours and offers that switch on by themselves</li>
        <li>Send an offer to your customers on WhatsApp in one tap</li>
        <li>Buttons for Google reviews and Instagram on the menu page</li>
      </ul>

      <h2>Run the café from your phone</h2>
      <p>
        See the day&apos;s sales, top items and slow hours from anywhere. Track stock, staff attendance and salary in the
        same app. If the internet goes, billing keeps working and the orders are sent when it is back. It is the same{" "}
        <Link href="/restaurant-billing-app">billing app</Link> on your phone, tablet and computer.
      </p>

      <h2>Start with your café today</h2>
      <p>
        <Link href="/register?b=restaurant">Register your café</Link>, add your menu and print your QR codes. Every feature is in
        every plan — see <Link href="/pricing">pricing</Link>, the <Link href="/features">features guide</Link> or{" "}
        <Link href="/contact">contact us</Link>.
      </p>

      <FaqSection faqs={FAQS} />
    </PublicPage>
  );
}
