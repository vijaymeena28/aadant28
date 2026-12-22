import { db } from "@/lib/db";
import { nextSeq } from "@/lib/counter";
import { todayKey } from "@/lib/time";

// Parcel / Delivery — har order ko ek token ("Parcel #12", "Zomato #3"). Token ek chhupi table hai:
// is tarah KOT, billing, print, reports bina badlav ke chalte hain. Token number roz 1 se; purani
// token table dobara kaam aati hai (bas us par koi khula bill na ho).

export const ORDER_TYPES = ["TAKEAWAY", "DELIVERY"] as const;
export type TakeawayType = (typeof ORDER_TYPES)[number];
// WEBSITE = restaurant ki apni website ka parcel order (lib/site-checkout.ts)
export const ORDER_SOURCES = ["WALK_IN", "PHONE", "ZOMATO", "SWIGGY", "WEBSITE", "OTHER"] as const;
export type OrderSource = (typeof ORDER_SOURCES)[number];

export const SOURCE_LABEL: Record<string, string> = { WALK_IN: "Walk-in", PHONE: "Phone", ZOMATO: "Zomato", SWIGGY: "Swiggy", WEBSITE: "Website", OTHER: "Other" };
export const TYPE_LABEL: Record<string, string> = { DINE_IN: "Dine-in", TAKEAWAY: "Parcel", DELIVERY: "Delivery" };

// Token ka naam — Zomato/Swiggy ho toh unka naam (kitchen ko pata rahe), warna Parcel / Delivery
function tokenPrefix(type: TakeawayType, source: OrderSource) {
  if (source === "ZOMATO") return "Zomato";
  if (source === "SWIGGY") return "Swiggy";
  return type === "DELIVERY" ? "Delivery" : "Parcel";
}

// Branch ka chhupa "Parcel & Delivery" area — pehli baar apne aap
async function takeawayArea(outletId: string) {
  const found = await db.diningArea.findFirst({ where: { outletId, kind: "TAKEAWAY" }, select: { id: true } });
  if (found) return found.id;
  const created = await db.diningArea.create({ data: { outletId, name: "Parcel & Delivery", kind: "TAKEAWAY", isActive: false, sortOrder: 999 } });
  return created.id;
}

// Naya token — khula bill wala token chhod ke agla number
export async function nextTokenTable(outletId: string, type: TakeawayType, source: OrderSource) {
  const areaId = await takeawayArea(outletId);
  const prefix = tokenPrefix(type, source);
  for (let tries = 0; tries < 50; tries++) {
    const n = await db.$transaction((tx) => nextSeq(tx, `token:${outletId}:${todayKey()}`));
    const label = `${prefix} #${n}`;
    const existing = await db.table.findUnique({
      where: { outletId_label: { outletId, label } },
      select: { id: true, label: true, kind: true, sessions: { where: { status: "ACTIVE" }, select: { id: true }, take: 1 } },
    });
    if (existing) {
      // Khula bill ho, ya owner ki asli table ka yahi naam ho — agla number
      if (existing.sessions.length > 0 || existing.kind === "DINE_IN") continue;
      await db.table.update({ where: { id: existing.id }, data: { kind: type, isActive: true, qrActive: false, diningAreaId: areaId } });
      return { id: existing.id, label };
    }
    const t = await db.table.create({ data: { outletId, diningAreaId: areaId, label, kind: type, qrActive: false } });
    return { id: t.id, label };
  }
  throw new Error("Could not get a token number");
}
