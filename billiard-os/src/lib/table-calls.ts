// Customer QR se "Waiter bulao / Paani / Bill lao" — types aur dikhane wale naam
export const CALL_TYPES = ["WAITER", "WATER", "BILL"] as const;
export type CallType = (typeof CALL_TYPES)[number];

export const CALL_LABEL: Record<CallType, string> = {
  WAITER: "Waiter needed",
  WATER: "Water needed",
  BILL: "Bill requested",
};
