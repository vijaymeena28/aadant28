import type { Metadata } from "next";
import Link from "next/link";
import { PublicPage } from "@/components/landing/PublicPage";
import { FaqSection } from "@/components/landing/FaqSection";

// Search ke liye alag page — "gym membership software / gym billing software" dhoondhne walon ke liye.
// Sirf wahi likho jo gym-os mein abhi chal raha hai (GymSection.tsx dekho).
export const metadata: Metadata = {
  title: "Gym Membership & Billing Software",
  description:
    "AADANT28 gym membership software: plans, renewals, pending dues, UPI and cash receipts, WhatsApp reminders and QR attendance for gyms in India.",
  alternates: { canonical: "/gym-membership-software" },
  openGraph: {
    title: "Gym Membership & Billing Software — AADANT28",
    description: "Members, renewals, dues, receipts and WhatsApp reminders in one simple app for your gym.",
    url: "/gym-membership-software",
  },
};

const FAQS = [
  {
    q: "How do members get a renewal reminder?",
    a: "The software lists the members whose plan is ending. Each name has a WhatsApp button with the message ready, so you only press send from your own WhatsApp.",
  },
  {
    q: "Can I bring my members from Excel or my old software?",
    a: "Yes. Export the members to Excel or CSV and upload the file. The columns are matched and every row is checked before anything is added.",
  },
  {
    q: "Can a member pay the fee in parts?",
    a: "Yes. Take a part payment and the rest stays in the pending dues list until it is paid.",
  },
  {
    q: "Do members need to download an app?",
    a: "No. They scan the QR at your counter and see their own page in the browser, with the days left on their plan and the option to renew by UPI.",
  },
  {
    q: "Do I need a fingerprint machine for attendance?",
    a: "No. Members check in with the gate QR, or staff enter the member number at the desk.",
  },
];

export default function GymMembershipSoftwarePage() {
  return (
    <PublicPage
      title="Gym membership and billing software"
      intro="A gym loses money when a renewal is forgotten. AADANT28 (Aadant 28) shows whose plan is ending, who still has to pay and who has stopped coming, with a WhatsApp message ready for each one."
    >
      <h2>Every member on one page</h2>
      <p>
        Keep the photo, phone number, emergency contact, plan, payments and visits of each member together. Add a new
        member with the plan and payment on one screen, and give them an ID card with a QR.
      </p>

      <h2>Plans the way you sell them</h2>
      <ul>
        <li>Monthly, quarterly, yearly and personal training plans</li>
        <li>Admission fee, discount and part payment</li>
        <li>Freeze a plan when a member is away, and the days are added back later</li>
      </ul>

      <h2>Renewals and dues</h2>
      <p>
        Open the app in the morning and see the plans ending soon, the plans already over and the money still to come. Send
        a WhatsApp reminder in one tap. Members can also renew from the counter QR and pay to your own UPI, and you confirm
        the payment.
      </p>

      <h2>Billing and receipts</h2>
      <ul>
        <li>Cash, UPI, card and bank payments, with a receipt each time</li>
        <li>Your logo and GST number on the receipt</li>
        <li>Protein, shakers and t-shirts sold from the same app, with stock</li>
        <li>Collection, expenses and profit in the reports, with Excel export</li>
      </ul>

      <h2>Stop members from leaving quietly</h2>
      <p>
        When a regular member has not come for a week, they show up in the at-risk list. A short message at the right time
        often brings them back before the plan ends.
      </p>

      <h2>More than fees</h2>
      <p>
        Trainers can give workout and diet charts from ready templates and track weight and measurements. Classes, walk-in
        inquiries, challenges and staff logins are part of the same{" "}
        <Link href="/gym-software">gym management software</Link>.
      </p>

      <h2>Move your gym over this week</h2>
      <p>
        <a href="/gym/register">Register your gym</a>, upload your member list and put the QR on the counter. New accounts
        get a 7-day free trial. See <Link href="/pricing">pricing</Link> or <Link href="/contact">contact us</Link> for a
        demo.
      </p>

      <FaqSection faqs={FAQS} />
    </PublicPage>
  );
}
