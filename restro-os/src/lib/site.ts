import { BUSINESS } from "@/lib/business";

// Public site ka pata + search wala parichay (metadata, sitemap, robots, JSON-LD)
export const SITE_URL = "https://www.aadant28.in";

export const SITE_DESCRIPTION =
  "AADANT28 (Aadant) — software for restaurants and hotels. Restaurants: QR menu ordering, kitchen KOT, GST billing, loyalty and reports. Hotels: room booking, check-in/out, room QR service, housekeeping and GST bills.";

// Google/Bing ke liye business ki pehchaan — "Aadant" naam se bhi
export function organizationJsonLd(sameAs: string[]) {
  return [
    {
      "@context": "https://schema.org",
      "@type": "Organization",
      name: BUSINESS.brand,
      alternateName: ["Aadant", "Aadant28", "AADANT 28"],
      url: SITE_URL,
      logo: `${SITE_URL}/logo-full.png`,
      email: BUSINESS.email,
      telephone: BUSINESS.phone,
      address: { "@type": "PostalAddress", streetAddress: BUSINESS.addressLines[0], addressLocality: "Jaipur", addressRegion: "Rajasthan", postalCode: "302022", addressCountry: "IN" },
      ...(sameAs.length ? { sameAs } : {}),
    },
    {
      "@context": "https://schema.org",
      "@type": "WebSite",
      name: BUSINESS.brand,
      alternateName: ["Aadant", "Aadant28"],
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
