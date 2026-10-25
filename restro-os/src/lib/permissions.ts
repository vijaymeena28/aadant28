// Role-based access — client (sidebar) aur server (APIs) dono yahi use karte hain
// Is file mein server-only import mat daalna

export type Role = "OWNER" | "MANAGER" | "CASHIER" | "KITCHEN" | "WAITER";

export const ROLES: Role[] = ["OWNER", "MANAGER", "CASHIER", "KITCHEN", "WAITER"];

export type Section =
  | "dashboard"
  | "insights"
  | "offers"
  | "orders"
  | "takeorder"
  | "kot"
  | "menu"
  | "tables"
  | "billing"
  | "customers"
  | "staff"
  | "settings"
  | "subscription"
  | "payments"
  | "rewards"
  | "qrorders"
  | "reservations"
  | "export"
  | "inventory"
  | "hr";

const ACCESS: Record<Section, Role[]> = {
  dashboard: ["OWNER", "MANAGER", "CASHIER"],
  // Sales insights + ROI — sirf owner/manager
  insights: ["OWNER", "MANAGER"],
  // Offers (Happy Hour waghera) — sirf owner/manager
  offers: ["OWNER", "MANAGER"],
  orders: ["OWNER", "MANAGER", "CASHIER", "KITCHEN", "WAITER"],
  // Staff khud order le (walk-in / phone / bina smartphone wala customer)
  takeorder: ["OWNER", "MANAGER", "CASHIER", "WAITER"],
  kot: ["OWNER", "MANAGER", "KITCHEN"],
  menu: ["OWNER", "MANAGER"],
  tables: ["OWNER", "MANAGER"],
  billing: ["OWNER", "MANAGER", "CASHIER"],
  customers: ["OWNER", "MANAGER", "CASHIER"],
  staff: ["OWNER", "MANAGER"],
  settings: ["OWNER", "MANAGER"],
  subscription: ["OWNER"],
  payments: ["OWNER"],
  rewards: ["OWNER", "MANAGER", "CASHIER"],
  qrorders: ["OWNER", "MANAGER"],
  // Table booking + waitlist — counter / waiter bhi (kitchen nahi)
  reservations: ["OWNER", "MANAGER", "CASHIER", "WAITER"],
  // Poora data download (customers ke phone waghera) — sirf owner
  export: ["OWNER"],
  inventory: ["OWNER", "MANAGER", "KITCHEN"],
  hr: ["OWNER", "MANAGER", "CASHIER", "KITCHEN", "WAITER"],
};

export function canAccess(role: string | undefined | null, section: Section) {
  if (!role) return false;
  return ACCESS[section].includes(role as Role);
}

export function rolesFor(section: Section): Role[] {
  return ACCESS[section];
}

// Login ke baad kis page pe bhejna hai
export function homeFor(role: string | undefined | null) {
  if (canAccess(role, "dashboard")) return "/dashboard";
  if (canAccess(role, "kot")) return "/dashboard/kot";
  return "/dashboard/orders";
}
