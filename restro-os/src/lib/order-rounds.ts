import { db } from "@/lib/db";

// Same table pe doosra/teesra order — "Extra order · Round 2" aur pehle kya mangaya tha.
// Cancel / payment-baaki wale orders round mein nahi gine jaate.
export interface RoundInfo {
  round: number; // 1 = pehla order
  earlier: { name: string; quantity: number }[]; // isse pehle ke rounds ki dishes (jodi hui)
}

export async function getRoundInfo(orders: { id: string; sessionId: string; createdAt: Date }[]): Promise<Map<string, RoundInfo>> {
  const result = new Map<string, RoundInfo>();
  const sessionIds = Array.from(new Set(orders.map((o) => o.sessionId)));
  if (!sessionIds.length) return result;

  const all = await db.order.findMany({
    where: { sessionId: { in: sessionIds }, status: { notIn: ["CANCELLED", "AWAITING_PAYMENT"] } },
    select: { id: true, sessionId: true, createdAt: true, items: { select: { itemName: true, variantName: true, quantity: true } } },
    orderBy: { createdAt: "asc" },
  });

  for (const o of orders) {
    const before = all.filter((x) => x.sessionId === o.sessionId && x.id !== o.id && x.createdAt < o.createdAt);
    const totals = new Map<string, number>();
    for (const b of before) {
      for (const i of b.items) {
        const name = i.variantName ? `${i.itemName} (${i.variantName})` : i.itemName;
        totals.set(name, (totals.get(name) ?? 0) + i.quantity);
      }
    }
    result.set(o.id, { round: before.length + 1, earlier: Array.from(totals, ([name, quantity]) => ({ name, quantity })) });
  }
  return result;
}
