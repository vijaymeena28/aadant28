import type { Metadata } from "next";
import Link from "next/link";
import { PublicPage } from "@/components/landing/PublicPage";
import { FaqSection } from "@/components/landing/FaqSection";

// Search ke liye alag page — "snooker club billing / management software" dhoondhne walon ke liye.
// Sirf wahi likho jo billiard-os mein abhi chal raha hai (BilliardSection.tsx dekho).
export const metadata: Metadata = {
  title: "Snooker & Pool Club Billing Software",
  description:
    "AADANT28 snooker club billing software: table time, food and drinks, UPI and cash, customer credit, GST bills and daily reports for snooker and pool clubs.",
  alternates: { canonical: "/snooker-club-billing-software" },
  openGraph: {
    title: "Snooker & Pool Club Billing Software — AADANT28",
    description: "Table bills, food orders, UPI and cash, customer credit, GST and daily reports for your club.",
    url: "/snooker-club-billing-software",
  },
};

const FAQS = [
  {
    q: "Can players pay by UPI from the table?",
    a: "Yes. Players scan the QR on the table, see their bill and pay to your own UPI with the amount filled in. AADANT28 takes no cut from the payment. You then mark the money as received.",
  },
  {
    q: "Can I keep a credit (udhaar) account for regular players?",
    a: "Yes. An unpaid amount can be kept on the player's name. It stays in the dues list until you collect it or write it off.",
  },
  {
    q: "Can it bill food and cold drinks too?",
    a: "Yes. Players can order from the table QR, and staff can add items at the counter. The order goes to the kitchen as a ticket, and the table card shows the food total next to the game.",
  },
  {
    q: "Does it make GST bills?",
    a: "Yes. Set GST on games once in the settings and it is added to the bill. You can download a GST report in Excel for your accountant.",
  },
  {
    q: "Can I run more than one club?",
    a: "Yes. You can switch between your clubs from one login. Each club has its own tables, rates and staff.",
  },
];

export default function SnookerClubBillingPage() {
  return (
    <PublicPage
      title="Snooker club billing software"
      intro="With AADANT28 (Aadant 28), table time, food, payments and dues sit on one screen. It is made for snooker, pool and carom clubs in India, and it works on any phone or computer."
    >
      <h2>The bill makes itself</h2>
      <p>
        The <Link href="/snooker-table-timer-software">table timer</Link> counts the time and the software works out the
        amount by your rate: per frame, per minute or per player. Print it on a Bluetooth or normal printer, or show it on
        the player&apos;s phone.
      </p>

      <h2>UPI, cash and card</h2>
      <ul>
        <li>Players pay by UPI from the table QR, straight to your account.</li>
        <li>Staff take cash or card at the counter and settle the table in one tap.</li>
        <li>QR payments wait for the owner to mark them received, so a payment that never came is not missed.</li>
        <li>The table is free for the next group at once.</li>
      </ul>

      <h2>Credit and unpaid bills</h2>
      <p>
        Regular players often say they will pay next time. Keep the amount on the player&apos;s name and it stays in one
        list, with the game it came from, until the money is collected.
      </p>

      <h2>Food and drinks on the same QR</h2>
      <p>
        The table QR also opens your menu with photos and prices. Orders reach the kitchen screen or print as a kitchen
        ticket. Stock of drinks and snacks goes down with every sale, with an alert when something is running low.
      </p>

      <h2>Keep an eye on the club from anywhere</h2>
      <ul>
        <li>Today&apos;s collection by cash, UPI and card</li>
        <li>Every game with its players, time and payment</li>
        <li>Discounts only by the owner or a manager, and each one is logged</li>
        <li>GST report in Excel, Tally export and a daily report on your phone</li>
      </ul>

      <h2>Staff and regular players</h2>
      <p>
        Give each staff member a login that shows only their work. Keep attendance, shifts and salary in the same place.
        For players, run offers and a loyalty card so they keep coming back to your club.
      </p>

      <h2>Start with your own tables</h2>
      <p>
        <a href="/billiard/register">Register your club</a>, add your tables and rates, and print the table QRs. New
        accounts get a 7-day free trial. See all <Link href="/billiard-software">snooker club features</Link>, check{" "}
        <Link href="/pricing">pricing</Link> or <Link href="/contact">contact us</Link> for a demo.
      </p>

      <FaqSection faqs={FAQS} />
    </PublicPage>
  );
}
