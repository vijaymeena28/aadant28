// Hotel ki apni website ("My Website") ke niyam — client + server dono use karte hain. Server-only import mat daalna.

export const SITE_MAX_PHOTOS = 12;
export const SITE_TAGLINE_MAX = 90;
export const SITE_ABOUT_MAX = 1200;
export const SITE_CAPTION_MAX = 60;

// Site ka naam (pata) — chhote angrezi akshar, ank, beech mein "-"; 3 se 40
export const SITE_NAME_RE = /^[a-z0-9](?:[a-z0-9-]{1,38})[a-z0-9]$/;

// Ye naam koi hotel nahi le sakta (hamare apne / bhram wale)
const RESERVED = new Set([
  "www", "admin", "api", "app", "apps", "mail", "email", "support", "help", "login", "logout", "register", "signup", "pay", "payment",
  "payments", "billing", "hotel", "hotels", "restaurant", "gym", "billiard", "snooker", "aadant", "aadant28", "aadant-28", "site", "sites",
  "test", "demo", "dashboard", "terms", "privacy", "contact", "about", "pricing", "blog", "status", "security", "official",
]);

// Site ka pata aadant28.in/<name> hai — restro-os ke apne top-level pages ke naam bhi koi site nahi le sakti.
// restro-os/src/lib/site-routes.ts ki APP_ROUTES ki copy — wahan naam jude toh yahan bhi jodo (dono same rakho).
export const APP_ROUTES: ReadonlySet<string> = new Set([
  "about", "admin", "api", "bill", "billiard-software", "cafe-billing-software", "careers", "contact", "dashboard", "features", "fonts",
  "gym-software", "hotel-software", "kot-software", "pricing", "print", "privacy", "qr-menu-ordering", "r", "refund-policy",
  "restaurant-billing-app", "restaurant-billing-software", "restaurant-pos-software", "sales", "site", "sitemap", "robots", "team", "terms",
  "snooker-table-timer-software", "snooker-club-billing-software", "hotel-software-for-small-hotels",
  "hotel-gst-billing-software", "guest-house-software", "gym-membership-software",
  "change-password", "forgot-password", "login", "register", "reset-password",
  "offers",
  "hotel", "billiard", "gym",
]);

// Galat ho toh sandesh, sahi ho toh null
export function siteNameProblem(name: string) {
  if (!SITE_NAME_RE.test(name) || name.includes("--")) return "Use 3 to 40 small letters, numbers and single dashes (for example hotel-sunrise)";
  if (RESERVED.has(name) || APP_ROUTES.has(name)) return "This name is not available. Please choose another one.";
  return null;
}

// "Hotel Royal Stay, Jaipur" → "hotel-royal-stay-jaipur"
export function suggestSiteName(hotelName: string) {
  const s = hotelName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/, "");
  return s.length >= 3 && !RESERVED.has(s) && !APP_ROUTES.has(s) ? s : `hotel-${s || "site"}`.slice(0, 40);
}

// Site ki photo ka folder (Vercel Blob) — har hotel ka apna
export function sitePhotoPrefix(restaurantId: string) {
  return `site/${restaurantId}/`;
}

// URL hamare Blob store ka aur isi hotel ke folder ka hai? (koi bahar ka link save na ho)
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
export const SITE_THEME_DEFAULT: SiteThemeKey = "royal";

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

// "Pay karke book" (instant booking) — guest kitna advance de: room ke andaaze ka itna pratishat
export const ADVANCE_PERCENTS = [25, 50, 100] as const;
export const ADVANCE_PERCENT_DEFAULT = 100;
export const CANCEL_POLICY_MAX = 300;
export function advancePercentOf(v: unknown) {
  return (ADVANCE_PERCENTS as readonly number[]).includes(Number(v)) ? Number(v) : ADVANCE_PERCENT_DEFAULT;
}
// Advance ki rakam (paise tak) — kam se kam ₹1, andaaze se zyada nahi
export function advanceFor(total: number, percent: number) {
  return Math.min(total, Math.max(1, Math.round(total * advancePercentOf(percent)) / 100));
}
