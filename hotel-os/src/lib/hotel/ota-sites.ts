// OTA par room ki ginti haath se — sites aur booking source ka mel. Client + server dono use karte hain (db import mat karna).

export const OTA_COUNT_SITES = ["BOOKING_COM", "MMT", "AGODA"] as const;
export type OtaCountSite = (typeof OTA_COUNT_SITES)[number];

export const OTA_SITE_LABEL: Record<OtaCountSite, string> = {
  BOOKING_COM: "Booking.com",
  MMT: "MakeMyTrip / Goibibo",
  AGODA: "Agoda",
};

// Booking ka source → site. Us site ne room becha toh wahan ki ginti site ne khud ghata di (dobara mat kehna)
// MakeMyTrip aur Goibibo ka ek hi panel (InGo-MMT) — ek hi ginti
export const SOURCE_SITE: Record<string, OtaCountSite> = {
  BOOKING_COM: "BOOKING_COM",
  MAKEMYTRIP: "MMT",
  GOIBIBO: "MMT",
  AGODA: "AGODA",
};

export const isOtaCountSite = (v: unknown): v is OtaCountSite => typeof v === "string" && (OTA_COUNT_SITES as readonly string[]).includes(v);
