// Role-based access — client (sidebar) aur server (APIs) dono yahi use karte hain
// Is file mein server-only import mat daalna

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
  // Members — trainer bhi dekh sake (apne clients ka chart / progress)
  members: ["OWNER", "MANAGER", "CASHIER", "WAITER"],
  // Paisa lena, dues, receipts
  billing: ["OWNER", "MANAGER", "CASHIER"],
  inquiries: ["OWNER", "MANAGER", "CASHIER"],
  attendance: ["OWNER", "MANAGER", "CASHIER", "WAITER", "KITCHEN"],
  // Workout / diet chart, PT session, body progress
  training: ["OWNER", "MANAGER", "WAITER"],
  products: ["OWNER", "MANAGER", "CASHIER"],
  classes: ["OWNER", "MANAGER", "CASHIER", "WAITER"],
  expenses: ["OWNER", "MANAGER"],
  reports: ["OWNER", "MANAGER"],
  // Referral, leaderboard, challenge, reviews
  engage: ["OWNER", "MANAGER"],
  staff: ["OWNER", "MANAGER"],
  settings: ["OWNER", "MANAGER"],
  subscription: ["OWNER"],
  payments: ["OWNER"],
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
  if (canAccess(role, "members")) return "/dashboard/members";
  return "/dashboard/attendance";
}
