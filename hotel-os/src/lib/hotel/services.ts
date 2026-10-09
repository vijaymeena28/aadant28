// Room ke QR se guest ki services — client + server dono use karte hain (server-only import mat daalna)

// "Staff bulao" ke button
export const STAFF_TYPES = [
  { key: "CLEAN_ROOM", label: "Clean my room", emoji: "🧹" },
  { key: "HELP", label: "Send someone to my room", emoji: "🙋" },
  { key: "DND", label: "Do not disturb", emoji: "🔕" },
  { key: "LATE_CHECKOUT", label: "Late check-out", emoji: "🕐" },
] as const;

export type StaffType = (typeof STAFF_TYPES)[number]["key"];

export const staffLabel = (key: string | null) => STAFF_TYPES.find((t) => t.key === key)?.label ?? "Staff request";

// Printed room card pe QR ke neeche — guest samjhe QR se kya kar sakta hai
export const CARD_SERVICES = [
  { emoji: "🧴", label: "Free items" },
  { emoji: "🍽️", label: "Order food" },
  { emoji: "🛎️", label: "Call staff" },
  { emoji: "📶", label: "WiFi" },
  { emoji: "💬", label: "WhatsApp" },
  { emoji: "📞", label: "Reception" },
  { emoji: "⭐", label: "Review us" },
  { emoji: "🆘", label: "Emergency" },
];

// Setup page pe pehli baar — HO badal sakta hai
export const DEFAULT_FREE_ITEMS = ["Towel", "Water bottle", "Extra pillow", "Blanket", "Toothbrush kit", "Soap & shampoo", "Toilet paper", "Iron"];

export const DEFAULT_EMERGENCY = [
  { label: "Police", phone: "112" },
  { label: "Ambulance", phone: "108" },
  { label: "Fire", phone: "101" },
];

// price = ek ka daam (variant + add-ons mila ke)
export type ServiceLine = { itemId: string; name: string; qty: number; price: number; variant?: string | null; addons?: string[] };

export function lineText(l: ServiceLine) {
  const extra = [l.variant, ...(l.addons ?? [])].filter(Boolean).join(", ");
  return `${l.qty} × ${l.name}${extra ? ` (${extra})` : ""}`;
}
