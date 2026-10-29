// Role-based access — client (sidebar) aur server (APIs) dono yahi use karte hain
// Is file mein server-only import mat daalna
// Owner Staff page se kisi bhi staff ka access khud chun sakta hai (customAccess) — tab role ka default nahi, wahi list.

// DB ke role naam restaurant wale hi hain — gym mein: CASHIER = Reception, WAITER = Trainer, KITCHEN = Helper
export type Role = "OWNER" | "MANAGER" | "CASHIER" | "KITCHEN" | "WAITER";

export const ROLES: Role[] = ["OWNER", "MANAGER", "CASHIER", "KITCHEN", "WAITER"];

export const ROLE_LABEL: Record<Role, string> = {
  OWNER: "Owner",
  MANAGER: "Manager",
  CASHIER: "Reception",
  WAITER: "Trainer",
  KITCHEN: "Helper",
};

export type Section =
  | "dashboard"
  | "members"
  | "clients"
  | "billing"
  | "inquiries"
  | "attendance"
  | "training"
  | "products"
  | "classes"
  | "expenses"
  | "reports"
  | "engage"
  | "staff"
  | "settings"
  | "subscription"
  | "payments"
  | "hr";

const ACCESS: Record<Section, Role[]> = {
  dashboard: ["OWNER", "MANAGER", "CASHIER"],
  // Saare members ki list / profile
  members: ["OWNER", "MANAGER", "CASHIER"],
  // Trainer — sirf apne clients (assigned / PT) — "My clients"
  clients: ["OWNER", "MANAGER", "WAITER"],
  // Paisa lena, dues, receipts
  billing: ["OWNER", "MANAGER", "CASHIER"],
  inquiries: ["OWNER", "MANAGER", "CASHIER"],
  // Member check-in desk
  attendance: ["OWNER", "MANAGER", "CASHIER", "KITCHEN"],
  // Workout / diet chart, PT session, body progress
  training: ["OWNER", "MANAGER", "WAITER"],
  products: ["OWNER", "MANAGER", "CASHIER"],
  classes: ["OWNER", "MANAGER", "CASHIER"],
  expenses: ["OWNER", "MANAGER"],
  reports: ["OWNER", "MANAGER"],
  // Referral, leaderboard, challenge, reviews
  engage: ["OWNER", "MANAGER"],
  staff: ["OWNER", "MANAGER"],
  settings: ["OWNER", "MANAGER"],
  subscription: ["OWNER"],
  payments: ["OWNER"],
  // Apni hazri / salary (manager ko sabki)
  hr: ["OWNER", "MANAGER", "CASHIER", "KITCHEN", "WAITER"],
};

// Ye sirf owner ke — kisi staff ko nahi diye ja sakte
const OWNER_ONLY: Section[] = ["subscription", "payments"];

// Staff page pe checkbox — kya kya diya ja sakta hai (sabse upar aam kaam)
export const ACCESS_OPTIONS: { section: Section; label: string; hint: string }[] = [
  { section: "clients", label: "My clients", hint: "Only members given to this trainer — PT, workout, diet, progress" },
  { section: "training", label: "Workout & diet", hint: "Make own workout / diet templates and give them" },
  { section: "hr", label: "Own attendance & salary", hint: "Check in / out, see own salary" },
  { section: "members", label: "All members", hint: "See and edit every member" },
  { section: "attendance", label: "Member check-in desk", hint: "Mark members' gym attendance" },
  { section: "classes", label: "Classes", hint: "Zumba / yoga class timetable and bookings" },
  { section: "billing", label: "Billing & dues (money)", hint: "Take payments, renewals, receipts" },
  { section: "inquiries", label: "Inquiries", hint: "New leads and follow-ups" },
  { section: "dashboard", label: "Dashboard", hint: "Today's numbers" },
  { section: "products", label: "Shop", hint: "Supplements / products sale" },
  { section: "expenses", label: "Expenses", hint: "Rent, bills, salary expenses" },
  { section: "reports", label: "Reports", hint: "Collection, profit, Excel" },
  { section: "engage", label: "Leaderboard & reviews", hint: "Referrals, challenges, reviews" },
  { section: "staff", label: "Staff", hint: "Add staff, Trainers & PT report" },
  { section: "settings", label: "Settings, plans & QR", hint: "Plans, counter QR, import" },
];

// Role ka default access
export function defaultAccess(role: string | undefined | null): Section[] {
  return ACCESS_OPTIONS.map((o) => o.section).filter((s) => ACCESS[s].includes(role as Role));
}

// access: owner ki chuni hui list (customAccess) — null/undefined = role ka default
export function canAccess(role: string | undefined | null, section: Section, access?: string[] | null) {
  if (!role) return false;
  if (role === "OWNER") return true;
  if (access) return !OWNER_ONLY.includes(section) && access.includes(section);
  return ACCESS[section].includes(role as Role);
}

export function rolesFor(section: Section): Role[] {
  return ACCESS[section];
}

// Login ke baad kis page pe bhejna hai
export function homeFor(role: string | undefined | null, access?: string[] | null) {
  if (canAccess(role, "dashboard", access)) return "/dashboard";
  if (canAccess(role, "members", access)) return "/dashboard/members";
  if (canAccess(role, "clients", access)) return "/dashboard/clients";
  if (canAccess(role, "attendance", access)) return "/dashboard/attendance";
  return "/dashboard/hr";
}
