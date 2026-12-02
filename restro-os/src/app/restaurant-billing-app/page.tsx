import type { Metadata } from "next";
import Link from "next/link";
import { PublicPage } from "@/components/landing/PublicPage";
import { FaqSection } from "@/components/landing/FaqSection";

// Search ke liye alag page — "restaurant billing app" (phone / tablet pe billing) dhoondhne walon ke liye
export const metadata: Metadata = {
  title: "Restaurant Billing App for Phone, Tablet & Computer",
  description:
    "AADANT28 restaurant billing app: make GST bills on your Android phone, iPhone, tablet or computer. KOT, Bluetooth printer, WhatsApp bill and offline billing.",
  alternates: { canonical: "/restaurant-billing-app" },
  openGraph: {
    title: "Restaurant Billing App — AADANT28",
    description: "Bill your restaurant from your phone: GST bills, KOT, Bluetooth printing and billing without internet.",
    url: "/restaurant-billing-app",
  },
};

const FAQS = [
  {
    q: "Which phone does the restaurant billing app work on?",
    a: "Any phone, tablet or computer with a browser — Android, iPhone, Windows or Mac. Open AADANT28, log in and you can install it on the home screen like an app.",
  },
  {
    q: "Can I print bills from my phone?",
    a: "Yes. Connect a Bluetooth thermal printer and print KOT and bills in 80mm or 58mm size. If you don't want to print, send the bill to the guest as a WhatsApp link.",
  },
  {
    q: "Does the billing app work without internet?",
    a: "Yes. If the internet goes, you can still take orders and print the KOT and bill. The orders are saved on the device and sent to the server by themselves when the internet comes back.",
  },
  {
    q: "Can my waiters use the app on their own phones?",
    a: "Yes. Give each staff member a login with a role. Waiters take orders on their phone, the kitchen sees them on the kitchen screen and the cashier settles the bill at the counter.",
  },
  {
    q: "Is the bill a proper GST bill?",
    a: "Yes. Add your GSTIN and tax rates once. Every bill shows CGST and SGST separately, and you can download a GST report in Excel at month end.",
  },
];

export default function RestaurantBillingAppPage() {
  return (
    <PublicPage
      title="Restaurant billing app"
      intro="AADANT28 (Aadant 28) is a restaurant billing app you can run on the phone in your pocket. Take the order, send the KOT, print or WhatsApp a GST bill and check the day's sales — from an Android phone, iPhone, tablet or computer."
    >
      <h2>Bill from any device you already own</h2>
      <p>
        There is no billing machine to buy. Open AADANT28 in the browser, log in and install it on your home screen like
        an app. The same account works on every device, so the owner can check sales on a phone while the cashier bills
        on a tablet or computer.
      </p>
      <ul>
        <li>Android phones and tablets</li>
        <li>iPhone and iPad</li>
        <li>Windows and Mac computers</li>
      </ul>

      <h2>From order to bill in a few taps</h2>
      <ul>
        <li>Pick the table, or choose parcel or delivery</li>
        <li>Tap the dishes — sizes, add-ons and notes included</li>
        <li>Send the KOT to the kitchen screen or printer</li>
        <li>Settle the bill by cash, UPI or card — or split it across them</li>
        <li>Print the bill, or send it to the guest on WhatsApp</li>
      </ul>

      <h2>Print from your phone</h2>
      <p>
        Connect a Bluetooth thermal printer and print KOT and bills in 80mm or 58mm size. The bill shows your restaurant
        name, GSTIN, items, CGST and SGST and the amount paid.
      </p>

      <h2>Keeps billing when the internet goes</h2>
      <p>
        A weak connection should not stop your counter. When the internet goes, keep taking orders and printing the KOT
        and bill. A bar on top shows how many orders are saved on the device. When the internet is back they are sent by
        themselves — no order is lost or added twice.
      </p>

      <h2>More than a billing app</h2>
      <p>
        Billing is one part of complete <Link href="/restaurant-pos-software">restaurant POS software</Link>. You also get{" "}
        <Link href="/qr-menu-ordering">QR menu ordering</Link> for guests, a{" "}
        <Link href="/kot-software">kitchen screen for KOT</Link>, offers and loyalty, inventory, staff attendance and
        daily reports. Running a café? See <Link href="/cafe-billing-software">café billing software</Link>.
      </p>

      <h2>Try the billing app today</h2>
      <p>
        <Link href="/register?b=restaurant">Register your restaurant</Link>, add your menu and print your first bill in minutes. See{" "}
        <Link href="/pricing">pricing</Link> or <Link href="/contact">contact us</Link> for a demo.
      </p>

      <FaqSection faqs={FAQS} />
    </PublicPage>
  );
}
