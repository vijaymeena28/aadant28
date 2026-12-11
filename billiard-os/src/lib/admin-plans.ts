// SHARED (restaurant + hotel) — admin panel: har business ka plan status. Restaurants aur Hotels dono list yahi use karti hain.
import type { BusinessType } from "@prisma/client";
import { db } from "@/lib/db";
import { firstBusinessIds, isFreeUser } from "@/lib/subscription";

type Owner = { id: string; name: string; email: string; phone: string | null; isSaasAdmin: boolean };

export interface PlanInfo {
  status: "ACTIVE" | "EXPIRED" | "NEVER" | "FREE_ACCOUNT";
  validTill: Date | null;
  plan: { id: string; name: string; source: string; note: string | null } | null;
}

// Saari ACTIVE subscriptions ek saath — business ya owner se match, sirf usi product (restaurant / hotel) ki
export async function planStatuses(product: BusinessType, businesses: { id: string; owners: Owner[] }[]): Promise<Map<string, PlanInfo>> {
  const ownerIds = businesses.flatMap((b) => b.owners.map((o) => o.id));
  const subs = await db.subscription.findMany({
    where: {
      status: "ACTIVE",
      product,
      endDate: { not: null },
      // Branch ke plan nahi; owner ke bina-business wale plan sirf uske pehle business ke (ek plan = ek business)
      outletId: null,
      OR: [{ restaurantId: { in: businesses.map((b) => b.id) } }, { restaurantId: null, userId: { in: ownerIds } }],
    },
    select: { id: true, restaurantId: true, userId: true, endDate: true, source: true, note: true, plan: { select: { displayName: true } } },
    orderBy: { endDate: "desc" },
  });

  // restaurantId / userId → subscriptions (endDate desc) — har business ke liye poori list scan nahi
  const byKey = new Map<string, typeof subs>();
  for (const s of subs) {
    for (const key of [s.restaurantId ? `r:${s.restaurantId}` : s.userId && `u:${s.userId}`]) {
      if (!key) continue;
      const list = byKey.get(key) || [];
      list.push(s);
      byKey.set(key, list);
    }
  }

  const first = await firstBusinessIds(ownerIds, product);
  const now = new Date();
  const out = new Map<string, PlanInfo>();
  for (const b of businesses) {
    const mine = [`r:${b.id}`, ...b.owners.filter((o) => first.get(o.id) === b.id).map((o) => `u:${o.id}`)]
      .flatMap((key) => byKey.get(key) || [])
      .sort((x, y) => y.endDate!.getTime() - x.endDate!.getTime());
    const active = mine.find((s) => s.endDate! >= now);
    const last = mine[0];
    const free = b.owners.some((o) => isFreeUser(o));
    out.set(b.id, {
      status: free ? "FREE_ACCOUNT" : active ? "ACTIVE" : last ? "EXPIRED" : "NEVER",
      validTill: active?.endDate ?? last?.endDate ?? null,
      plan: active ? { id: active.id, name: active.plan.displayName, source: active.source, note: active.note } : null,
    });
  }
  return out;
}
