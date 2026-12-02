import type { Metadata } from "next";
import Link from "next/link";
import { PublicPage } from "@/components/landing/PublicPage";
import { FaqSection } from "@/components/landing/FaqSection";

// Search ke liye alag page — "KOT software / kitchen display system" dhoondhne walon ke liye
export const metadata: Metadata = {
  title: "KOT Software & Kitchen Display System for Restaurants",
  description:
    "AADANT28 KOT software: every order reaches the kitchen screen or thermal printer at once, with table number, notes, a kitchen timer and late alerts.",
  alternates: { canonical: "/kot-software" },
  openGraph: {
    title: "KOT Software & Kitchen Display — AADANT28",
    description: "Kitchen order tickets on a screen or printer, with a timer and late alerts, for Indian restaurants.",
    url: "/kot-software",
  },
};

const FAQS = [
  {
    q: "What is a KOT in a restaurant?",
    a: "KOT means kitchen order ticket. It tells the kitchen what to cook, for which table, and with which notes. In AADANT28 a KOT is made by itself the moment an order is placed.",
  },
  {
    q: "Do I need a printer for KOT?",
    a: "No. The kitchen can read every order on the kitchen screen — any tablet, phone or computer. If you prefer paper, the KOT can also print on a Bluetooth thermal printer.",
  },
  {
    q: "What happens when a table orders again?",
    a: "The extra items come to the kitchen as a new KOT marked as an extra round for the same table, and everything stays on one bill.",
  },
  {
    q: "How does the kitchen know an order is late?",
    a: "A kitchen timer runs on every ticket. When an order takes too long it is marked late, so the kitchen can pick it up first.",
  },
];

export default function KotSoftwarePage() {
  return (
    <PublicPage
      title="KOT software & kitchen display"
      intro="With AADANT28 (Aadant 28), every order becomes a kitchen order ticket (KOT) the moment it is placed. It shows on the kitchen screen and can print on a thermal printer — no shouting orders, no lost paper slips."
    >
      <h2>How the KOT reaches your kitchen</h2>
      <ul>
        <li>A waiter takes the order at the counter, or the guest orders from the table QR.</li>
        <li>The order appears on the kitchen screen as a big, easy-to-read ticket with a sound.</li>
        <li>The ticket shows the table number, each dish, the spice level and any notes.</li>
        <li>The kitchen marks it Preparing and then Ready. The guest sees the status on their phone.</li>
      </ul>

      <h2>Kitchen screen or printed KOT — or both</h2>
      <p>
        Use any tablet, phone or computer as the kitchen display. If your kitchen prefers paper, print the KOT on a
        Bluetooth thermal printer in 80mm or 58mm size. Many restaurants use the screen for the kitchen and a printed
        slip for the counter.
      </p>

      <h2>A timer on every order</h2>
      <p>
        Each ticket has a kitchen timer. Orders that are running late are marked, so they are cooked first and food goes
        out on time. Voice alerts can announce new orders when hands are busy.
      </p>

      <h2>Extra rounds without confusion</h2>
      <p>
        When a table orders three more rotis, the kitchen gets a new KOT marked as an extra round for the same table.
        Staff always know it is the same table and not a new guest, and the table still gets one bill.
      </p>

      <h2>Why a digital KOT is better than a paper pad</h2>
      <ul>
        <li>No mistakes from handwriting or orders shouted across the room</li>
        <li>Every order is saved in the app — nothing depends on a paper slip</li>
        <li>Parcel, delivery and dine-in orders are clearly marked</li>
        <li>Works even when the internet goes — KOT and bill still print</li>
      </ul>

      <h2>Part of complete restaurant software</h2>
      <p>
        The KOT is built into AADANT28&apos;s <Link href="/restaurant-pos-software">restaurant POS software</Link>, together
        with <Link href="/restaurant-billing-software">GST billing</Link>,{" "}
        <Link href="/qr-menu-ordering">QR menu ordering</Link>, inventory and reports.
      </p>

      <h2>Set up your kitchen screen today</h2>
      <p>
        <Link href="/register?b=restaurant">Register your restaurant</Link>, add your menu and open the kitchen screen on any
        device. See <Link href="/pricing">pricing</Link> or <Link href="/contact">contact us</Link> for a demo.
      </p>

      <FaqSection faqs={FAQS} />
    </PublicPage>
  );
}
