import { BUSINESS } from "@/lib/business";

// Public site ka pata + search wala parichay (metadata, sitemap, robots, JSON-LD)
export const SITE_URL = "https://www.aadant28.in";

// Business ke baaki profiles (Google Business, Facebook, LinkedIn, YouTube, JustDial...) — banne ke baad yahan URL daalo,
// JSON-LD "sameAs" mein jaate hain taki Google samjhe ye sab ek hi AADANT28 hai. Instagram admin settings se aata hai.
export const SOCIAL_PROFILES: string[] = [];

export const SITE_DESCRIPTION =
  "AADANT28 (Aadant) — software for restaurants, hotels and billiard clubs. Restaurants: QR menu ordering, kitchen KOT, GST billing, loyalty and reports. Hotels: room booking, check-in/out, room QR service, housekeeping and GST bills. Billiard clubs: table timers, per-player bills and QR payments.";

// Google/Bing ke liye business ki pehchaan — "Aadant" naam se bhi
export function organizationJsonLd(sameAs: string[]) {
  return [
    {
      "@context": "https://schema.org",
      "@type": "Organization",
      name: BUSINESS.brand,
      alternateName: ["Aadant", "Aadant28", "Aadant 28", "AADANT 28"],
      url: SITE_URL,
      logo: `${SITE_URL}/logo-full.png`,
      email: BUSINESS.email,
      telephone: BUSINESS.phone,
      address: { "@type": "PostalAddress", streetAddress: BUSINESS.addressLines[0], addressLocality: "Jaipur", addressRegion: "Rajasthan", postalCode: "302022", addressCountry: "IN" },
      ...(sameAs.length || SOCIAL_PROFILES.length ? { sameAs: [...sameAs, ...SOCIAL_PROFILES] } : {}),
    },
    {
      "@context": "https://schema.org",
      "@type": "WebSite",
      name: BUSINESS.brand,
      alternateName: ["Aadant", "Aadant28", "Aadant 28"],
      url: SITE_URL,
    },
    {
      "@context": "https://schema.org",
      "@type": "SoftwareApplication",
      name: "AADANT28",
      alternateName: "Aadant",
      applicationCategory: "BusinessApplication",
      operatingSystem: "Web, Android, iOS",
      description: SITE_DESCRIPTION,
      url: SITE_URL,
    },
  ];
}

// FAQ — Google search mein sawaal-jawab dikhne ke liye (jo page pe dikhe wahi yahan bhi ho)
export interface Faq {
  q: string;
  a: string;
}
export function faqJsonLd(faqs: Faq[]) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
  };
}
