import Link from "next/link";
import Image from "next/image";
import { BUSINESS } from "@/lib/business";

const columns = [
  {
    title: "Product",
    links: [
      { label: "Features", href: "/#features" },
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
export function SiteFooter() {
  return (
    <footer className="bg-[#0F2E57] text-white/80">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 py-12 grid gap-10 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div>
          <div className="flex items-center gap-2">
            <Image src="/logo.png" alt="" width={28} height={28} className="rounded ring-2 ring-white/20" />
            <span className="font-[family-name:var(--font-display)] font-bold text-lg text-white">{BUSINESS.brand}</span>
          </div>
          <address className="not-italic mt-4 text-sm leading-relaxed">
            {BUSINESS.addressLines.map((l) => (
              <span key={l} className="block">{l}</span>
            ))}
            <a href={`mailto:${BUSINESS.email}`} className="block mt-2 hover:text-white">{BUSINESS.email}</a>
            <a href={BUSINESS.phoneHref} className="block hover:text-white">{BUSINESS.phone}</a>
          </address>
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
