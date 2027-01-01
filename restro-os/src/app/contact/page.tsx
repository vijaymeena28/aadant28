import type { Metadata } from "next";
import { Mail, MapPin, Phone } from "lucide-react";
import { PublicPage } from "@/components/landing/PublicPage";
import { SocialButtons } from "@/components/landing/SocialButtons";
import { getSocialLinks } from "@/lib/site-settings";
import { BUSINESS } from "@/lib/business";

export const metadata: Metadata = { title: "Contact Us — Book a Free Demo",
  alternates: { canonical: "/contact" },
  description: "Contact AADANT28 for a free demo of our restaurant, hotel and billiard software. Call or WhatsApp 9057703502, or email support@aadant28.in.",
};

export default async function ContactPage() {
  const links = await getSocialLinks();
  const items = [
    { icon: Mail, label: "Email", value: BUSINESS.email, href: `mailto:${BUSINESS.email}` },
    { icon: Phone, label: "Phone", value: BUSINESS.phone, href: BUSINESS.phoneHref },
    { icon: MapPin, label: "Address", value: BUSINESS.addressLines.join(", "), href: null },
  ];

  return (
    <PublicPage
      title="Contact Us"
      intro="For questions about your account, billing, payments or setting up your restaurant, reach us here."
    >
      <div className="not-prose mb-6">
        <p className="text-sm font-semibold text-[#0B2545] mb-2">Chat with us directly</p>
        <SocialButtons links={links} />
      </div>

      <div className="not-prose grid gap-4">
        {items.map(({ icon: Icon, label, value, href }) => (
          <div key={label} className="flex items-start gap-4 rounded-2xl border border-[#E3EDF7] p-5">
            <span className="w-11 h-11 rounded-xl bg-[#E8F3FE] text-[#1E6FD9] flex items-center justify-center shrink-0">
              <Icon size={20} />
            </span>
            <div>
              <p className="text-sm text-[#5B6B82]">{label}</p>
              {href ? (
                <a href={href} className="font-semibold text-[#0B2545] no-underline hover:text-[#1E6FD9] break-all">
                  {value}
                </a>
              ) : (
                <p className="font-semibold text-[#0B2545] mb-0">{value}</p>
              )}
            </div>
          </div>
        ))}
      </div>

      <h2 className="!mt-12">Business details</h2>
      <p>
        {BUSINESS.legalName}
        <br />
        {BUSINESS.addressLines.join(", ")}
      </p>

      <h2>Payment or refund issues</h2>
      <p>
        If a payment failed but money was deducted, or you need a refund, email us with your registered email address,
        the payment date and the amount. Please see our <a href="/refund-policy">Refund &amp; Cancellation Policy</a>.
      </p>

      <h2>Grievance Officer</h2>
      <p>
        {BUSINESS.grievanceOfficer}
        <br />
        Email: <a href={`mailto:${BUSINESS.email}`}>{BUSINESS.email}</a>
      </p>
    </PublicPage>
  );
}
