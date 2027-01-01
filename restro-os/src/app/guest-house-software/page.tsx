import type { Metadata } from "next";
import Link from "next/link";
import { PublicPage } from "@/components/landing/PublicPage";
import { FaqSection } from "@/components/landing/FaqSection";

// Search ke liye alag page — "guest house management / booking / billing software" dhoondhne walon ke liye.
// Sirf wahi likho jo hotel-os mein abhi chal raha hai (HotelSection.tsx dekho).
export const metadata: Metadata = {
  title: "Guest House Management Software",
  description:
    "AADANT28 guest house software: room bookings, guest ID and register, advance and balance, bills on WhatsApp and calendar sync with Airbnb and Booking.com.",
  alternates: { canonical: "/guest-house-software" },
  openGraph: {
    title: "Guest House Management Software — AADANT28",
    description: "Bookings, guest register, payments and bills for guest houses, lodges and homestays, on your phone.",
    url: "/guest-house-software",
  },
};

const FAQS = [
  {
    q: "Is this useful for a homestay or a lodge?",
    a: "Yes. Guest houses, lodges, homestays and small hotels all use the same software. Use only the parts you need, such as bookings, the guest register and bills.",
  },
  {
    q: "Can I keep guest ID proof in it?",
    a: "Yes. Guest details and ID proof such as Aadhaar, passport, licence or voter ID are saved with the stay. For foreign guests it also takes the details needed for Form C.",
  },
  {
    q: "Can I use it if I do not have a GST number?",
    a: "Yes. You can keep bookings, payments and bills in the same way. Add your GST number later if you register for GST.",
  },
  {
    q: "Can I take an advance and the rest at check-out?",
    a: "Yes. Record the advance by cash, UPI or card. The bill at check-out takes it off and shows only the balance.",
  },
];

export default function GuestHouseSoftwarePage() {
  return (
    <PublicPage
      title="Guest house management software"
      intro="Running a guest house often means one person does everything. AADANT28 (Aadant 28) keeps bookings, guest details, payments and bills on your phone, so the register and the diary can go."
    >
      <h2>Bookings you can trust</h2>
      <p>
        Take a walk-in or a booking for later dates. You can pick only the rooms that are free on those dates, so two
        guests are never promised the same room. Change the dates or the room, or extend a stay, when plans change.
      </p>

      <h2>A digital guest register</h2>
      <p>
        Names, phone numbers and ID proof are saved with each stay. When the police ask for the register, it is ready. When
        a guest comes back, you can find their old stay by name.
      </p>

      <h2>Airbnb and Booking.com without double bookings</h2>
      <p>
        If you also list your rooms online, connect the calendar links. A booking on Airbnb, Booking.com or Agoda blocks
        the room here, and your direct bookings block it there.
      </p>

      <h2>Simple money</h2>
      <ul>
        <li>Advance, part payment and balance by cash, UPI or card</li>
        <li>Your own UPI QR on the bill, with the money going straight to you</li>
        <li>Food, extra bed and other charges on the same bill</li>
        <li>The bill link sent on WhatsApp in one tap, or printed</li>
      </ul>

      <h2>Help with the daily work</h2>
      <ul>
        <li>Rooms move to cleaning after check-out, and staff mark them ready from their phone</li>
        <li>Repairs are written down with the room, the person on it and the cost</li>
        <li>A reminder message with the map for guests arriving tomorrow</li>
        <li>A request for a Google review after the stay</li>
      </ul>

      <h2>Room to grow</h2>
      <p>
        Opening a second property? Run both from one login. Read more about{" "}
        <Link href="/hotel-software-for-small-hotels">software for small hotels</Link>,{" "}
        <Link href="/hotel-gst-billing-software">hotel GST billing</Link> or all{" "}
        <Link href="/hotel-software">hotel software features</Link>.
      </p>

      <h2>Start today</h2>
      <p>
        <a href="/hotel/register">Register your guest house</a>, add your rooms and take the next booking on your phone. New
        accounts get a 7-day free trial. See <Link href="/pricing">pricing</Link> or{" "}
        <Link href="/contact">contact us</Link> for a demo.
      </p>

      <FaqSection faqs={FAQS} />
    </PublicPage>
  );
}
