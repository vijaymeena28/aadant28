// Business ki website ka chhota pata — aadant28.in/<name> (middleware.ts hotel ya restaurant ke page pe bhejta hai).
// Ye hamare apne top-level pages / folders hain: inke naam koi site nahi le sakti, aur middleware inhe site nahi samajhta.
// NAYA top-level page / folder (src/app/<naam>, public/<folder>, ya naya app basePath) banao toh uska naam YAHAN bhi jodo,
// aur hotel-os/src/lib/hotel/site-rules.ts ki APP_ROUTES list mein bhi (dono same rakho — business_sites table ek hi hai).
// Edge (middleware) mein bhi chalta hai — koi import mat daalna.

export const APP_ROUTES: ReadonlySet<string> = new Set([
  // src/app
  "about", "admin", "api", "bill", "billiard-software", "cafe-billing-software", "careers", "contact", "dashboard", "features", "fonts",
  "gym-software", "hotel-software", "kot-software", "pricing", "print", "privacy", "qr-menu-ordering", "r", "refund-policy",
  "restaurant-billing-app", "restaurant-billing-software", "restaurant-pos-software", "sales", "site", "sitemap", "robots", "team", "terms",
  // Search ke liye bane pages
  "snooker-table-timer-software", "snooker-club-billing-software", "hotel-software-for-small-hotels",
  "hotel-gst-billing-software", "guest-house-software", "gym-membership-software",
  // src/app/(auth)
  "change-password", "forgot-password", "login", "register", "reset-password",
  // public/ ke folder
  "offers",
  // Alag apps (basePath) — next.config.mjs rewrites
  "hotel", "billiard", "gym",
]);

// Site ke naam ka niyam (my-site-rules.ts / hotel site-rules.ts jaisa hi): 3 se 40, chhote akshar, ank, beech mein "-"
const SITE_NAME_RE = /^[a-z0-9](?:[a-z0-9-]{1,38})[a-z0-9]$/;

// "/vijay" jaisa pata kisi site ka ho sakta hai? (hamara page nahi, naam sahi)
export function shortSiteName(pathname: string) {
  const name = pathname.slice(1);
  if (!SITE_NAME_RE.test(name) || name.includes("--") || APP_ROUTES.has(name)) return null;
  return name;
}
