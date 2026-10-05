// Offers ka hisaab — server (asli discount) aur customer menu (dikhane ke liye) dono yahi use karte hain.
// Saare samay IST mein.

export interface OfferRule {
  id: string;
  name: string;
  discountType: "PERCENT" | "FLAT";
  value: number;
  maxDiscount: number | null;
  scope: "ALL" | "CATEGORY" | "ITEMS";
  categoryIds: string[];
  itemIds: string[];
  days: number[]; // 0 = Sunday
  startTime: string | null; // "15:00"
  endTime: string | null;
  startDate: string | null; // "2026-10-20"
  endDate: string | null;
  minBill: number | null;
  isActive: boolean;
}

export interface OfferLine {
  menuItemId: string;
  categoryId: string;
  total: number;
}

const round2 = (n: number) => Math.round(n * 100) / 100;
export const DAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

// Abhi IST mein — din, "HH:MM", "YYYY-MM-DD"
export function istNow(at: Date = new Date()) {
  const ist = new Date(at.getTime() + 5.5 * 3600_000);
  const iso = ist.toISOString();
  return { dow: ist.getUTCDay(), time: iso.slice(11, 16), date: iso.slice(0, 10) };
}

// Offer is waqt chalu hai? (raat 11 se 1 baje jaisa aadhi-raat paar wala samay bhi)
export function isOfferLive(o: OfferRule, at: Date = new Date()) {
  if (!o.isActive) return false;
  const now = istNow(at);
  if (o.startDate && now.date < o.startDate) return false;
  if (o.endDate && now.date > o.endDate) return false;
  if (o.startTime && o.endTime) {
    const overnight = o.endTime <= o.startTime;
    const inside = overnight ? now.time >= o.startTime || now.time < o.endTime : now.time >= o.startTime && now.time < o.endTime;
    // Raat ke baad wala hissa pichhle din ka maana jaata hai
    const day = overnight && now.time < o.endTime ? (now.dow + 6) % 7 : now.dow;
    return inside && o.days.includes(day);
  }
  return o.days.includes(now.dow);
}

// Ye dish offer mein aati hai?
export function offerCovers(o: OfferRule, menuItemId: string, categoryId: string) {
  if (o.scope === "ALL") return true;
  if (o.scope === "CATEGORY") return o.categoryIds.includes(categoryId);
  return o.itemIds.includes(menuItemId);
}

// Ek order pe is offer se kitni chhoot
export function offerDiscount(o: OfferRule, lines: OfferLine[], subtotal: number) {
  if (o.minBill && subtotal < o.minBill) return 0;
  const base = lines.filter((l) => offerCovers(o, l.menuItemId, l.categoryId)).reduce((a, l) => a + l.total, 0);
  if (base <= 0) return 0;
  let d = o.discountType === "PERCENT" ? (base * o.value) / 100 : o.value;
  if (o.discountType === "PERCENT" && o.maxDiscount) d = Math.min(d, o.maxDiscount);
  return round2(Math.min(d, base));
}

// Sabse faydemand chalu offer (ek order pe ek hi offer)
export function bestOffer(offers: OfferRule[], lines: OfferLine[], subtotal: number, at: Date = new Date()) {
  let best: { offer: OfferRule; discount: number } | null = null;
  for (const o of offers) {
    if (!isOfferLive(o, at)) continue;
    const d = offerDiscount(o, lines, subtotal);
    if (d > 0 && (!best || d > best.discount)) best = { offer: o, discount: d };
  }
  return best;
}

// "10% off" / "₹50 off"
export function offerValueLabel(o: Pick<OfferRule, "discountType" | "value">) {
  return o.discountType === "PERCENT" ? `${Number(o.value)}% off` : `₹${Number(o.value)} off`;
}

// "Mon–Fri · 3:00 PM – 5:00 PM" jaisa saaf samay
function fmtTime(t: string) {
  const [h, m] = t.split(":").map(Number);
  return `${((h + 11) % 12) + 1}${m ? `:${String(m).padStart(2, "0")}` : ""} ${h < 12 ? "AM" : "PM"}`;
}
export function offerWhenLabel(o: Pick<OfferRule, "days" | "startTime" | "endTime" | "startDate" | "endDate">) {
  const parts: string[] = [];
  if (o.days.length && o.days.length < 7) parts.push(o.days.slice().sort().map((d) => DAY_SHORT[d]).join(", "));
  if (o.startTime && o.endTime) parts.push(`${fmtTime(o.startTime)} – ${fmtTime(o.endTime)}`);
  if (o.startDate || o.endDate) parts.push(`${o.startDate ?? "…"} to ${o.endDate ?? "…"}`);
  return parts.join(" · ") || "Every day";
}

// DB row (Decimal) → saada object
export function toOfferRule(r: {
  id: string; name: string; discountType: string; value: unknown; maxDiscount: unknown; scope: string;
  categoryIds: string[]; itemIds: string[]; days: number[]; startTime: string | null; endTime: string | null;
  startDate: string | null; endDate: string | null; minBill: unknown; isActive: boolean;
}): OfferRule {
  return {
    id: r.id,
    name: r.name,
    discountType: r.discountType === "FLAT" ? "FLAT" : "PERCENT",
    value: Number(r.value),
    maxDiscount: r.maxDiscount == null ? null : Number(r.maxDiscount),
    scope: r.scope === "CATEGORY" || r.scope === "ITEMS" ? r.scope : "ALL",
    categoryIds: r.categoryIds,
    itemIds: r.itemIds,
    days: r.days,
    startTime: r.startTime,
    endTime: r.endTime,
    startDate: r.startDate,
    endDate: r.endDate,
    minBill: r.minBill == null ? null : Number(r.minBill),
    isActive: r.isActive,
  };
}
