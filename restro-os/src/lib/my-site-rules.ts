import { APP_ROUTES } from "@/lib/site-routes";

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
// Parcel (takeaway) order — kitni der mein lene aayenge (minute), aur note
export const TAKEAWAY_PICKUP = ["ASAP", "30", "45", "60", "90"] as const;
export const TAKEAWAY_NOTE_MAX = 200;
// Table ki booking rakam — zyada se zyada
export const TABLE_DEPOSIT_MAX = 5000;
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
  // Hamare apne pages (aadant28.in/pricing...) ke naam bhi nahi — site ka pata aadant28.in/<name> hai
  if (RESERVED.has(name) || APP_ROUTES.has(name)) return "This name is not available. Please choose another one.";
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
  return s.length >= 3 && !RESERVED.has(s) && !APP_ROUTES.has(s) ? s : `restaurant-${s || "site"}`.slice(0, 40);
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

// Site ke rang (theme) — owner "My Website" mein chunta hai. Rang CSS variables ban ke page pe lagte hain (--s-*).
// accent pe safed text padha jaaye (4.5:1 se upar) — naya rang jodo toh ye dekh lena. Dono apps mein same list rakho.
export const SITE_THEMES = {
  saffron: { label: "Saffron", ink: "#2A1810", deep: "#1A0E08", accent: "#C2410C", accent2: "#9A3412", glow: "#FDBA74", soft: "#FBF4EC", line: "#EADBC8" },
  royal: { label: "Royal blue", ink: "#0B2545", deep: "#07182E", accent: "#1E5FBF", accent2: "#174C9A", glow: "#9CC4F5", soft: "#F2F6FC", line: "#D7E3F4" },
  forest: { label: "Forest", ink: "#11261D", deep: "#0A1811", accent: "#1F6B4A", accent2: "#17543A", glow: "#A3D9BC", soft: "#F1F7F3", line: "#D3E5DA" },
  wine: { label: "Wine", ink: "#2B0F1A", deep: "#1B0910", accent: "#9F1239", accent2: "#7F0E2D", glow: "#F9A8B8", soft: "#FCF3F5", line: "#F0D5DC" },
  lagoon: { label: "Lagoon", ink: "#0B2A2E", deep: "#061B1E", accent: "#0F766E", accent2: "#0B5C56", glow: "#8ADBD1", soft: "#EFF8F7", line: "#CFE7E4" },
  onyx: { label: "Black & gold", ink: "#141210", deep: "#0A0908", accent: "#8A6714", accent2: "#6E520F", glow: "#E6C877", soft: "#F8F5EE", line: "#E7DFCB" },
} as const;
export type SiteThemeKey = keyof typeof SITE_THEMES;
export const SITE_THEME_KEYS = Object.keys(SITE_THEMES) as SiteThemeKey[];
export const SITE_THEME_DEFAULT: SiteThemeKey = "saffron";

export function isSiteTheme(k: unknown): k is SiteThemeKey {
  return typeof k === "string" && Object.prototype.hasOwnProperty.call(SITE_THEMES, k);
}

// Galat / khaali ho toh app ka default
export function siteThemeKey(k: unknown): SiteThemeKey {
  return isSiteTheme(k) ? k : SITE_THEME_DEFAULT;
}

// Page ke <main style={...}> ke liye
export function siteThemeVars(key: string | null | undefined): Record<string, string> {
  const t = SITE_THEMES[siteThemeKey(key)];
  return { "--s-ink": t.ink, "--s-deep": t.deep, "--s-accent": t.accent, "--s-accent2": t.accent2, "--s-glow": t.glow, "--s-soft": t.soft, "--s-line": t.line };
}
