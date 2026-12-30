// AADANT28 team ke role — admin form, team page aur API teeno yahi list use karte hain (koi server import nahi)
export const TEAM_ROLES = ["DEVELOPER", "EDITOR", "DESIGNER", "MARKETING", "SUPPORT", "OTHER"] as const;
export type TeamRole = (typeof TEAM_ROLES)[number];
export const TEAM_ROLE_LABEL: Record<TeamRole, string> = {
  DEVELOPER: "Developer",
  EDITOR: "Editor",
  DESIGNER: "Designer",
  MARKETING: "Marketing",
  SUPPORT: "Support",
  OTHER: "Other",
};
export const teamRoleLabel = (r: string) => TEAM_ROLE_LABEL[r as TeamRole] ?? "Team";

// Demo card — kis app ka, kahan khulta hai
export const DEMO_APPS = [
  { product: "RESTAURANT", label: "Restaurant", base: "", about: "QR menu, orders, kitchen, billing, stock" },
  { product: "HOTEL", label: "Hotel", base: "/hotel", about: "Rooms, bookings, check-in, bills, room service" },
  { product: "BILLIARD", label: "Billiard", base: "/billiard", about: "Tables, game timers, billing, food orders" },
  { product: "GYM", label: "Gym", base: "/gym", about: "Members, plans, attendance, payments, classes" },
] as const;
