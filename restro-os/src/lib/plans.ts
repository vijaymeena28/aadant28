import type { BusinessType } from "@prisma/client";
import { db } from "@/lib/db";
import { planPrice } from "@/lib/plan-pricing";
import type { PlanBasic } from "@/lib/plan-display";

export type PlanCard = PlanBasic & { features: string[] };

// Website pe dikhne wale plans — restaurant aur hotel alag (admin → Plans), offer chalu ho toh offer price
export async function getPublicPlans(product: BusinessType = "RESTAURANT"): Promise<PlanCard[]> {
  const rows = await db.plan
    .findMany({ where: { isActive: true, product }, orderBy: { sortOrder: "asc" } })
    .catch(() => []);
  return rows.map((p) => {
    const offer = planPrice(p);
    return {
      id: p.id,
      displayName: p.displayName,
      description: p.description,
      price: offer.price,
      listPrice: offer.listPrice,
      offerLabel: offer.offerLabel,
      offerEndsAt: offer.offerEndsAt,
      duration: p.duration,
      features: Array.isArray(p.features) ? p.features.map(String) : [],
    };
  });
}

// Event offer ki patti — logic shared file mein (Subscribe page bhi use karta hai)
export { getWebsiteOffer, type WebsiteOffer } from "@/lib/plan-pricing";

// Dikhane ka logic (discount, features) — client bhi use karta hai, isliye alag file mein
export { periodLabel } from "@/lib/plan-display";
