// Role-based access (hotel-os) — client (sidebar) aur server (APIs) dono yahi use karte hain.
// Is file mein server-only import mat daalna.
import { HOTEL_ACCESS, hotelHomeFor, type HotelSection } from "@/lib/hotel/access";

// RESTAURANT / ACCOUNTS = "Other staff" ko di gayi desk (lib/hotel/access.ts) — database mein role KITCHEN
export type Role = "OWNER" | "MANAGER" | "CASHIER" | "KITCHEN" | "WAITER" | "RESTAURANT" | "ACCOUNTS";

export const ROLES: Role[] = ["OWNER", "MANAGER", "CASHIER", "KITCHEN", "WAITER"];

// Hotel ke kaam ke saath common sections (staff, settings, plan, attendance)
type CommonSection = "staff" | "settings" | "subscription" | "hr" | "export";

export type Section = CommonSection | HotelSection;

const ACCESS: Record<Section, Role[]> = {
  staff: ["OWNER", "MANAGER"],
  settings: ["OWNER", "MANAGER"],
  subscription: ["OWNER"],
  // Poora data download (guest details waghera) — sirf owner
  export: ["OWNER"],
  hr: ["OWNER", "MANAGER", "CASHIER", "KITCHEN", "WAITER", "RESTAURANT", "ACCOUNTS"],
  ...HOTEL_ACCESS,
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
  return hotelHomeFor(role);
}
