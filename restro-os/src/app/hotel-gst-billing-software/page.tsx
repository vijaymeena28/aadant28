import type { Metadata } from "next";
import Link from "next/link";
import { PublicPage } from "@/components/landing/PublicPage";
import { FaqSection } from "@/components/landing/FaqSection";

// Search ke liye alag page — "hotel GST billing software" dhoondhne walon ke liye.
// GST ki baatein hotel-os/src/lib/hotel/tax.ts jaisi hi rakho (₹7,500 tak 5%, upar 18%) — wahan badle toh yahan bhi badlo.
export const metadata: Metadata = {
  title: "Hotel GST Billing Software",
  description:
    "AADANT28 hotel GST billing software: room rent, food and extras on one GST bill, 5% or 18% picked by the room rate, company GSTIN and Excel report for your CA.",
  alternates: { canonical: "/hotel-gst-billing-software" },
  openGraph: {
    title: "Hotel GST Billing Software — AADANT28",
    description: "One GST bill for room rent, food and extras, with CGST and SGST, company GSTIN and an Excel report.",
    url: "/hotel-gst-billing-software",
  },
};

const FAQS = [
  {
    q: "What GST rate does the software use for hotel rooms?",
    a: "With the automatic setting it uses 5% when the room rate is up to ₹7,500 for a night and 18% above that. You can also set your own fixed rate or turn GST off. Please confirm the right rate for your hotel with your accountant.",
  },
  {
    q: "Can I put a company's GSTIN on the bill?",
    a: "Yes. For company and group bookings the bill can be made in the company's name with its GSTIN.",
  },
  {
    q: "Does the bill show CGST and SGST separately?",
    a: "Yes. Both are shown on separate lines, along with your GST number and the SAC code for accommodation.",
  },
  {
    q: "Does it file my GST return?",
    a: "No. It gives you a GST report in Excel for the dates you choose. You or your accountant use that report to file the return.",
  },
  {
    q: "Can I use it without GST registration?",
    a: "Yes. Choose No GST in the settings and the bill is made without tax.",
  },
];

export default function HotelGstBillingPage() {
  return (
    <PublicPage
      title="Hotel GST billing software"
      intro="At check-out the guest is in a hurry. AADANT28 (Aadant 28) has the bill ready, with room rent, food, extras and GST already added up and the advance taken off."
    >
      <h2>One bill for the whole stay</h2>
      <ul>
        <li>Room rent for each night, with weekend or festival rates where they apply</li>
        <li>Extra bed and meal plan</li>
        <li>Food orders from the room, laundry and other charges</li>
        <li>Discount and service charge, if you use them</li>
        <li>Advance and part payments taken off, so the balance is clear</li>
      </ul>

      <h2>GST picked by the room rate</h2>
      <p>
        Hotel GST depends on the price of the room for the night. Choose the automatic setting and the software uses 5% for
        a room up to ₹7,500 a night and 18% above that. The bill shows CGST and SGST on their own lines. For food, laundry
        and other extras you set the GST rate yourself, and choose whether your prices already include it.
      </p>

      <h2>Company and group bills</h2>
      <p>
        For a wedding, a tour group or a company, book many rooms together and give one GST bill in the company&apos;s name
        with its GSTIN. One payment can be split across the rooms.
      </p>

      <h2>Print it or send it</h2>
      <p>
        Print the bill, save it as a PDF or send the link to the guest on WhatsApp. Your UPI QR is on the bill, so the guest
        can pay the balance straight to your account.
      </p>

      <h2>Less work at the end of the month</h2>
      <ul>
        <li>GST report in Excel for the dates you choose</li>
        <li>Income by room, food and other charges, and by cash, UPI and card</li>
        <li>Payments and charges of earlier days can be changed by the owner only</li>
        <li>Bookings, payments and guests in one Excel file when your accountant asks</li>
      </ul>

      <h2>Part of complete hotel software</h2>
      <p>
        Billing works together with bookings, check-in, housekeeping and the cash drawer in our{" "}
        <Link href="/hotel-software">hotel management software</Link>. See how it suits{" "}
        <Link href="/hotel-software-for-small-hotels">small hotels</Link> and{" "}
        <Link href="/guest-house-software">guest houses</Link>.
      </p>

      <h2>Make your first bill today</h2>
      <p>
        <a href="/hotel/register">Register your hotel</a>, add your rooms and GST number, and check out a test guest. New
        accounts get a 7-day free trial. See <Link href="/pricing">pricing</Link> or{" "}
        <Link href="/contact">contact us</Link> for a demo.
      </p>

      <FaqSection faqs={FAQS} />
    </PublicPage>
  );
}
