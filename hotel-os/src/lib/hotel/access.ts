// Hotel ke sections, kaun kya khol sakta hai, roles ke hotel wale naam.
// Client + server dono use karte hain — server-only import mat daalna.
import type { Role } from "@/lib/permissions";

export type HotelSection = "frontdesk" | "rooms" | "housekeeping" | "menu" | "reports";

// CASHIER = front desk (reception), WAITER = housekeeping, KITCHEN = baaki staff (sirf attendance)
export const HOTEL_ACCESS: Record<HotelSection, Role[]> = {
  frontdesk: ["OWNER", "MANAGER", "CASHIER"],
  rooms: ["OWNER", "MANAGER"],
  housekeeping: ["OWNER", "MANAGER", "CASHIER", "WAITER"],
  // Hotel restaurant ka menu (room service)
  menu: ["OWNER", "MANAGER"],
  // Kamai, GST Excel, guest register
  reports: ["OWNER", "MANAGER"],
};

// Login ke baad staff kahan jaaye
export function hotelHomeFor(role: string | undefined | null) {
  const can = (s: HotelSection) => !!role && HOTEL_ACCESS[s].includes(role as Role);
  if (can("frontdesk")) return "/dashboard";
  if (can("housekeeping")) return "/dashboard/housekeeping";
  return "/dashboard/hr";
}

// Staff page aur sidebar pe roles ke hotel wale naam
export const HOTEL_ROLE_INFO: Record<string, { label: string; desc: string; color: string }> = {
  OWNER: { label: "Owner", desc: "Full access", color: "bg-gray-900 text-white" },
  MANAGER: { label: "Manager", desc: "Rooms, rates, bookings, staff, settings", color: "bg-indigo-100 text-indigo-700" },
  CASHIER: { label: "Front desk", desc: "Bookings, check-in/out, bills, housekeeping", color: "bg-green-100 text-green-700" },
  KITCHEN: { label: "Other staff", desc: "Attendance and salary only", color: "bg-yellow-100 text-yellow-700" },
  WAITER: { label: "Housekeeping", desc: "Room cleaning status", color: "bg-blue-100 text-blue-700" },
};
