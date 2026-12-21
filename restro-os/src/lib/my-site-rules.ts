// Restaurant ki apni website ("My Website") ke niyam — client + server dono use karte hain. Server-only import mat daalna.
// (hotel-os mein iska jodidaar: src/lib/hotel/site-rules.ts — naam ke niyam dono mein same rakho, table ek hi hai.)

export const SITE_MAX_PHOTOS = 12;
export const SITE_TAGLINE_MAX = 90;
export const SITE_ABOUT_MAX = 1200;
export const SITE_CAPTION_MAX = 60;
export const SITE_TIMINGS_MAX = 80;

// "Book a table" form
export const BOOK_MAX_GUESTS = 20;
export const BOOK_MAX_DAYS_AHEAD = 60;
export const BOOK_NOTE_MAX = 200;
// Request ka nishaan (reservations.status / createdBy)
export const WEBSITE_REQUEST = "REQUESTED";
export const WEBSITE_SOURCE = "website";

// Site ka naam (pata) — chhote angrezi akshar, ank, beech mein "-"; 3 se 40
export const SITE_NAME_RE = /^[a-z0-9](?:[a-z0-9-]{1,38})[a-z0-9]$/;

// Ye naam koi nahi le sakta (hamare apne / bhram wale)
const RESERVED = new Set([
  "www", "admin", "api", "app", "apps", "mail", "email", "support", "help", "login", "logout", "register", "signup", "pay", "payment",
  "payments", "billing", "hotel", "hotels", "restaurant", "gym", "billiard", "snooker", "aadant", "aadant28", "aadant-28", "site", "sites",
  "test", "demo", "dashboard", "terms", "privacy", "contact", "about", "pricing", "blog", "status", "security", "official",
]);

// Galat ho toh sandesh, sahi ho toh null
export function siteNameProblem(name: string) {
  if (!SITE_NAME_RE.test(name) || name.includes("--")) return "Use 3 to 40 small letters, numbers and single dashes (for example royal-rasoi)";
  if (RESERVED.has(name)) return "This name is not available. Please choose another one.";
  return null;
}

// "Royal Rasoi, Jaipur" → "royal-rasoi-jaipur"
export function suggestSiteName(businessName: string) {
  const s = businessName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/, "");
  return s.length >= 3 && !RESERVED.has(s) ? s : `restaurant-${s || "site"}`.slice(0, 40);
}

// Site ki photo ka folder (Vercel Blob) — har business ka apna
export function sitePhotoPrefix(restaurantId: string) {
  return `site/${restaurantId}/`;
}

// URL hamare Blob store ka aur isi restaurant ke folder ka hai? (koi bahar ka link save na ho)
export function isOwnSitePhoto(url: string, restaurantId: string) {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && u.hostname.endsWith(".public.blob.vercel-storage.com") && u.pathname.startsWith(`/${sitePhotoPrefix(restaurantId)}`);
  } catch {
    return false;
  }
}

// "Open in Maps" — sirf Google Maps ka https link
export function isMapUrl(url: string) {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && /^(www\.|maps\.)?google\.[a-z.]{2,6}$|^maps\.app\.goo\.gl$|^goo\.gl$|^g\.co$/.test(u.hostname);
  } catch {
    return false;
  }
}
