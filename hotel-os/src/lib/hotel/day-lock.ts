import { startOfToday } from "@/lib/time";

// Din lock — raat ka hisaab ban gaya toh pichhle din ki payment / charge sirf owner badal sakta hai
export const DAY_LOCK_MSG = "This entry is from an earlier day. Only the owner can change it.";

export function dayLocked(createdAt: Date, role: string) {
  return role !== "OWNER" && createdAt < startOfToday();
}
