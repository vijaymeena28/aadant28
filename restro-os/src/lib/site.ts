import { BUSINESS } from "@/lib/business";

// Public site ka pata + search wala parichay (metadata, sitemap, robots, JSON-LD)
export const SITE_URL = "https://www.aadant28.in";

// Business ke baaki profiles (Google Business, Facebook, LinkedIn, YouTube, JustDial...) — banne ke baad yahan URL daalo,
// JSON-LD "sameAs" mein jaate hain taki Google samjhe ye sab ek hi AADANT28 hai. Instagram admin settings se aata hai.
export const SOCIAL_PROFILES: string[] = ["https://www.youtube.com/@aadant28"];

export const SITE_DESCRIPTION =
  "AADANT28 (Aadant): software for restaurants, hotels, billiard clubs and gyms. QR menu ordering, KOT, GST billing, room booking and table timers.";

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
  ];
}

// Har product (restaurant / hotel / billiard) ka software + plans ke asli daam — Google ko price dikhane ke liye
export function softwareJsonLd(opts: { name: string; description: string; path: string; prices: number[] }) {
  const prices = opts.prices.filter((p) => p > 0);
  return {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: opts.name,
    applicationCategory: "BusinessApplication",
    operatingSystem: "Web, Android, iOS",
    description: opts.description,
    url: `${SITE_URL}${opts.path}`,
    publisher: { "@type": "Organization", name: BUSINESS.brand, url: SITE_URL },
    ...(prices.length
      ? { offers: { "@type": "AggregateOffer", priceCurrency: "INR", lowPrice: Math.min(...prices), highPrice: Math.max(...prices), offerCount: prices.length } }
      : {}),
  };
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
