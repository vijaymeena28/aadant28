import Link from "next/link";
import { BUSINESS } from "@/lib/business";
import { FullLogo } from "@/components/Logo";
import { SocialIcons } from "./SocialButtons";
import { getSocialLinks } from "@/lib/site-settings";

const columns = [
  {
    title: "Product",
    links: [
      { label: "Restaurant software", href: "/" },
      { label: "Hotel software", href: "/hotel-software" },
      { label: "Software for small hotels", href: "/hotel-software-for-small-hotels" },
      { label: "Hotel GST billing software", href: "/hotel-gst-billing-software" },
      { label: "Guest house software", href: "/guest-house-software" },
      { label: "Billiard club software", href: "/billiard-software" },
      { label: "Snooker table timer software", href: "/snooker-table-timer-software" },
      { label: "Snooker club billing software", href: "/snooker-club-billing-software" },
      { label: "Gym software", href: "/gym-software" },
      { label: "Gym membership software", href: "/gym-membership-software" },
      { label: "Restaurant billing software", href: "/restaurant-billing-software" },
      { label: "Restaurant POS software", href: "/restaurant-pos-software" },
      { label: "Restaurant billing app", href: "/restaurant-billing-app" },
      { label: "Café billing software", href: "/cafe-billing-software" },
      { label: "KOT software", href: "/kot-software" },
      { label: "QR menu ordering", href: "/qr-menu-ordering" },
      { label: "Features", href: "/#features" },
      { label: "Features guide", href: "/features" },
      { label: "Pricing", href: "/pricing" },
      { label: "Log in", href: "/login" },
      { label: "Register", href: "/register" },
    ],
  },
  {
    title: "Company",
    links: [
      { label: "About Us", href: "/about" },
      { label: "Contact Us", href: "/contact" },
      { label: "Careers", href: "/careers" },
      { label: "Team Login", href: "/team/login" },
    ],
  },
  {
    title: "Policies",
    links: [
      { label: "Terms & Conditions", href: "/terms" },
      { label: "Privacy Policy", href: "/privacy" },
      { label: "Refund & Cancellation", href: "/refund-policy" },
    ],
  },
];

// Public pages ka footer — policy links Razorpay verification ke liye har page pe
export async function SiteFooter() {
  const links = await getSocialLinks();
  return (
    <footer className="bg-[#0F2E57] text-white/80">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 py-12 grid gap-10 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div>
          <Link href="/" aria-label="AADANT28 home" className="inline-block">
            <FullLogo iconClassName="h-14 w-14" textClassName="text-2xl" />
          </Link>
          <address className="not-italic mt-4 text-sm leading-relaxed">
            {BUSINESS.addressLines.map((l) => (
              <span key={l} className="block">{l}</span>
            ))}
            <a href={`mailto:${BUSINESS.email}`} className="block mt-1 py-1.5 hover:text-white">{BUSINESS.email}</a>
            <a href={BUSINESS.phoneHref} className="block py-1.5 hover:text-white">{BUSINESS.phone}</a>
          </address>
          <SocialIcons links={links} />
        </div>
        {columns.map((col) => (
          <div key={col.title}>
            <p className="text-sm font-semibold text-white mb-3">{col.title}</p>
            <ul className="space-y-2 text-sm">
              {col.links.map((l) => (
                <li key={l.href}>
                  <Link href={l.href} className="hover:text-white">{l.label}</Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-white/10">
        <p className="mx-auto max-w-6xl px-4 sm:px-6 py-5 text-xs text-white/60">
          &copy; {new Date().getFullYear()} {BUSINESS.legalName}. All rights reserved.
        </p>
      </div>
    </footer>
  );
}
