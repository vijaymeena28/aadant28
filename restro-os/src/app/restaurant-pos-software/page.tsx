import type { Metadata } from "next";
import Link from "next/link";
import { PublicPage } from "@/components/landing/PublicPage";
import { FaqSection } from "@/components/landing/FaqSection";

// Search ke liye alag page — "restaurant POS software / POS system" dhoondhne walon ke liye
export const metadata: Metadata = {
  title: "Restaurant POS Software for India — Orders, KOT, GST Bills",
  description:
    "AADANT28 restaurant POS software: take orders at the counter or by table QR, send KOT to the kitchen, print GST bills and see daily sales. No hardware to buy.",
  alternates: { canonical: "/restaurant-pos-software" },
  openGraph: {
    title: "Restaurant POS Software for India — AADANT28",
    description: "A restaurant POS that runs on your phone, tablet or computer — orders, KOT, GST bills and daily reports.",
    url: "/restaurant-pos-software",
  },
};

const FAQS = [
  {
    q: "What is restaurant POS software?",
    a: "POS means point of sale. Restaurant POS software is where you take the order, send it to the kitchen, make the bill and record the payment. AADANT28 does all of this and also keeps your menu, tables, stock, staff and reports in the same place.",
  },
  {
    q: "Do I need to buy a POS machine?",
    a: "No. AADANT28 runs in the browser on any phone, tablet or computer — Android, iPhone, Windows or Mac. You can install it like an app and connect a Bluetooth thermal printer for KOT and bills.",
  },
  {
    q: "Does the POS work when the internet is down?",
    a: "Yes. You can keep taking orders and printing the KOT and bill. A bar on top shows how many orders are saved on the device, and they are sent to the server by themselves when the internet is back.",
  },
  {
    q: "Can several staff use the POS at the same time?",
    a: "Yes. Give each person their own login and role — owner, manager, cashier, waiter or kitchen. Everyone sees the same live orders and tables on their own device.",
  },
  {
    q: "Can I use one POS for more than one branch?",
    a: "Yes. You can run several branches from one account and send the menu of one branch to the others, so you change it once instead of in every branch.",
  },
];

export default function RestaurantPosSoftwarePage() {
  return (
    <PublicPage
      title="Restaurant POS software"
      intro="AADANT28 (Aadant 28) is a restaurant POS system for India that runs on the phone, tablet or computer you already have. Take orders, send KOT to the kitchen, print GST bills and see the day's sales — without buying a POS machine."
    >
      <h2>One screen for the whole restaurant</h2>
      <p>
        The POS shows every table — which are free, which are busy, and the running bill of each one. New orders ring
        with a sound, so the counter never misses one. Tap a table to add dishes, send them to the kitchen and settle the
        bill when the guests are ready to leave.
      </p>
      <ul>
        <li>Dine-in, parcel and delivery orders in one place</li>
        <li>Orders from the counter and from the table QR on the same bill</li>
        <li>Table reservations and a waitlist for busy evenings</li>
        <li>Phone alerts for new orders, even when the app is closed</li>
      </ul>

      <h2>Orders go straight to the kitchen</h2>
      <p>
        Every order becomes a kitchen ticket (KOT). It shows on the kitchen screen as a big, easy-to-read ticket and can
        print on a thermal printer. A kitchen timer marks orders that are running late. Read more about the{" "}
        <Link href="/kot-software">KOT and kitchen screen</Link>.
      </p>

      <h2>GST bills and every way to pay</h2>
      <p>
        Add your GSTIN and tax rates once. Every bill shows CGST and SGST separately and prints on an 80mm or 58mm
        printer, or goes to the guest as a WhatsApp link. One bill can be split across cash, UPI and card. See{" "}
        <Link href="/restaurant-billing-software">restaurant billing software</Link> for the details.
      </p>

      <h2>Know your numbers every night</h2>
      <ul>
        <li>Daily report with cash, UPI and card totals</li>
        <li>Top dishes and slow hours, so you can plan stock and staff</li>
        <li>GST report in Excel and an export for Tally</li>
        <li>Inventory, staff attendance and salary in the same app</li>
      </ul>

      <h2>Why restaurants pick AADANT28 as their POS</h2>
      <ul>
        <li>No hardware to buy and nothing to install on a server</li>
        <li>Works on Android, iPhone, Windows and Mac</li>
        <li>Keeps billing when the internet goes</li>
        <li>
          <Link href="/qr-menu-ordering">QR menu ordering</Link>, offers, loyalty and reports are included in every plan
        </li>
      </ul>

      <h2>Start using the POS today</h2>
      <p>
        <Link href="/register?b=restaurant">Register your restaurant</Link>, add your menu and tables, and take your first order in
        minutes. See <Link href="/pricing">pricing</Link>, read the <Link href="/features">features guide</Link> or{" "}
        <Link href="/contact">contact us</Link> for a demo.
      </p>

      <FaqSection faqs={FAQS} />
    </PublicPage>
  );
}
