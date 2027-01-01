import type { Metadata } from "next";
import Link from "next/link";
import { PublicPage } from "@/components/landing/PublicPage";
import { FaqSection } from "@/components/landing/FaqSection";

// Search ke liye alag page — "hotel management software for small hotels" dhoondhne walon ke liye.
// Sirf wahi likho jo hotel-os mein abhi chal raha hai (HotelSection.tsx dekho).
export const metadata: Metadata = {
  title: "Hotel Software for Small Hotels in India",
  description:
    "Simple hotel management software for small hotels: room board, bookings, check-in with ID, GST bills, housekeeping and a daily owner report on your phone.",
  alternates: { canonical: "/hotel-software-for-small-hotels" },
  openGraph: {
    title: "Hotel Software for Small Hotels — AADANT28",
    description: "Rooms, bookings, check-in, GST bills and housekeeping on one phone. Made for small hotels in India.",
    url: "/hotel-software-for-small-hotels",
  },
};

const FAQS = [
  {
    q: "How many rooms do I need to use this?",
    a: "There is no minimum. A hotel with five rooms and a hotel with fifty rooms use the same software. Type a range such as 101-120 and all the rooms are added together.",
  },
  {
    q: "Do I need a computer at reception?",
    a: "No. It opens in the browser of any phone, tablet or computer. Many of the screens are also available in Hindi.",
  },
  {
    q: "Does it connect with Booking.com and Airbnb?",
    a: "It syncs calendars with Airbnb, Booking.com, Agoda and any site that gives an iCal link. A booking there blocks the room here, and a booking here blocks it there. Prices and guest messages are still handled on those sites.",
  },
  {
    q: "Can the owner check the hotel from home?",
    a: "Yes. The owner can open the room board and reports from anywhere. Every night a report comes on the phone and by email, with problems such as unpaid money and late check-outs listed first.",
  },
  {
    q: "Can I give rooms for a few hours?",
    a: "Yes. Turn on hourly stays in the software and set rates by the hour for each room type.",
  },
];

export default function SmallHotelSoftwarePage() {
  return (
    <PublicPage
      title="Hotel software for small hotels"
      intro="Most hotel software is built for big chains. AADANT28 (Aadant 28) is for the owner who runs the hotel with a small team and wants rooms, bookings, bills and cash in one simple place."
    >
      <h2>The whole hotel on one screen</h2>
      <p>
        The room board shows which rooms are free, occupied, being cleaned or under repair. Today&apos;s arrivals and
        departures sit on top, with the late ones in red. Tap a room to check a guest in or out.
      </p>

      <h2>What a small hotel gets</h2>
      <ul>
        <li>Booking calendar that offers only free rooms, so the same room is not given twice</li>
        <li>Check-in with guest details and ID proof, and a guest register ready for the police</li>
        <li>GST bill with room rent, food and extra charges</li>
        <li>Ready WhatsApp messages for confirmation, reminder and bill, sent from your own WhatsApp</li>
        <li>Housekeeping and repair lists on staff phones</li>
        <li>A QR in every room for food orders, towels, water and help</li>
      </ul>

      <h2>Know where the cash went</h2>
      <p>
        When you are not at the hotel, cash is the biggest worry. Each shift opens with the cash in the drawer, and cash
        payments are added by themselves, so the count at closing shows any shortage. Only the owner can change
        payments of earlier days, and discounts asked by staff wait for your approval.
      </p>

      <h2>Better rates on busy days</h2>
      <p>
        Set weekend and festival rates once and they apply by themselves. With smart pricing you can also make a rule, for
        example to raise the rate when most of the rooms are full.
      </p>

      <h2>Setup without a computer expert</h2>
      <ul>
        <li>Add room types with their rate, then the room numbers.</li>
        <li>Add your GST number and UPI.</li>
        <li>Give your staff their logins. Each person sees only their own work.</li>
        <li>Take the first booking.</li>
      </ul>

      <h2>More for your kind of stay</h2>
      <p>
        Running a lodge or a guest house? See <Link href="/guest-house-software">guest house software</Link>. For bills and
        tax, read about <Link href="/hotel-gst-billing-software">hotel GST billing</Link>. The full list is on the{" "}
        <Link href="/hotel-software">hotel software</Link> page.
      </p>

      <h2>Try it with your own rooms</h2>
      <p>
        <a href="/hotel/register">Register your hotel</a> and add your rooms. New accounts get a 7-day free trial and there
        is no setup fee. See <Link href="/pricing">pricing</Link> or <Link href="/contact">contact us</Link> for a demo.
      </p>

      <FaqSection faqs={FAQS} />
    </PublicPage>
  );
}
