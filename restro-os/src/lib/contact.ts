// "Contact Us" form ke topics — form aur API dono yahi list use karte hain
export const CONTACT_TOPICS = ["Book a demo", "Pricing question", "Help with setup", "Payment or refund", "Other"] as const;
export const CONTACT_STATUSES = ["NEW", "CONTACTED", "CLOSED"] as const;

// Hamare 4 business — form ka "Your business" dropdown
export const CONTACT_BUSINESSES = ["RESTAURANT", "HOTEL", "BILLIARD", "GYM"] as const;
export type ContactBusiness = (typeof CONTACT_BUSINESSES)[number];
export const CONTACT_BUSINESS_LABEL: Record<ContactBusiness, string> = {
  RESTAURANT: "Restaurant / Cafe",
  HOTEL: "Hotel",
  BILLIARD: "Billiard / Snooker club",
  GYM: "Gym",
};
