// SHARED (chaaron app mein same file) — demo account mein kya band hai. Middleware (edge) bhi chalata hai: yahan koi import mat daalna.
// Band: account delete, password, plan khareedna, payment settings (asli paisa), chhape QR ka order, staff login banana,
// website publish, aur email / WhatsApp bhejna. Sirf dekhna (GET) khula hai.

const NO_CHANGE = [
  "/api/account",
  "/api/auth/change-password",
  "/api/subscription",
  "/api/payment-settings",
  "/api/qr-orders",
  "/api/staff",
  "/api/site",
  "/api/offers/send",
  "/api/customers/winback",
  "/api/billing/share",
  "/api/whatsapp-settings",
  "/api/whatsapp-todo",
  "/api/gym/reminders",
];

// Hotel ka WhatsApp message banana GET se hota hai — woh bhi band
const NO_OPEN = [/^\/api\/bookings\/[^/]+\/share$/];

const under = (path: string, base: string) => path === base || path.startsWith(`${base}/`);

// pathname = basePath (/hotel, /gym...) ke bina
export function demoBlocked(method: string, pathname: string) {
  const path = pathname.replace(/\/+$/, "");
  if (NO_OPEN.some((re) => re.test(path))) return true;
  if (method === "GET" || method === "HEAD") return false;
  return NO_CHANGE.some((b) => under(path, b));
}
