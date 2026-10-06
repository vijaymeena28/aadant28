import { unstable_cache, revalidateTag } from "next/cache";
import { db } from "@/lib/db";
import { toOfferRule, type OfferRule } from "@/lib/offers";

// Customer wala menu cache — har QR scan pe DB se poora menu na aaye.
// Owner menu badle (menu APIs) toh clearMenuCache turant purana cache hata deta hai; warna max 5 min.
const menuTag = (restaurantId: string) => `menu:${restaurantId}`;

export function getPublicMenu(restaurantId: string, outletId: string) {
  return unstable_cache(
    async () => {
      const categories = await db.menuCategory.findMany({
        where: { outletId, isActive: true },
        include: {
          items: {
            where: { isAvailable: true },
            orderBy: { sortOrder: "asc" },
            include: {
              variants: {
                where: { isAvailable: true },
                orderBy: { sortOrder: "asc" },
              },
              addons: {
                where: { isAvailable: true },
                orderBy: { sortOrder: "asc" },
              },
            },
          },
        },
        orderBy: { sortOrder: "asc" },
      });
      // Sirf woh categories jinme items hain
      return categories.filter((cat) => cat.items.length > 0);
    },
    ["public-menu", outletId],
    { tags: [menuTag(restaurantId)], revalidate: 300 }
  )();
}

// Upsell ("Goes well with") — har dish ke liye max 2 sujhav.
// Pehle owner ke chune (suggestIds), phir data se: pichhle 90 din mein jo dishes 3+ orders mein saath aayi.
// 1 ghante cache; owner menu badle toh clearMenuCache ke saath ye bhi taaza.
export function getUpsellSuggestions(restaurantId: string, outletId: string) {
  return unstable_cache(
    async () => {
      const items = await db.menuItem.findMany({
        where: { outletId, isAvailable: true, category: { isActive: true } },
        select: { id: true, suggestIds: true },
      });
      const available = new Set(items.map((i) => i.id));
      const pairs = await db.$queryRaw<{ a: string; b: string; n: number }[]>`
        SELECT a."menuItemId" AS a, b."menuItemId" AS b, COUNT(DISTINCT a."orderId")::int AS n
        FROM order_items a
        JOIN order_items b ON b."orderId" = a."orderId" AND b."menuItemId" <> a."menuItemId"
        JOIN orders o ON o.id = a."orderId"
        WHERE o."outletId" = ${outletId}
          AND o."createdAt" > now() - interval '90 days'
          AND o.status <> 'CANCELLED'
        GROUP BY 1, 2
        HAVING COUNT(DISTINCT a."orderId") >= 3
        ORDER BY n DESC
        LIMIT 2000
      `;
      const out: Record<string, string[]> = {};
      const push = (from: string, to: string) => {
        if (from === to || !available.has(to)) return;
        const list = (out[from] ||= []);
        if (list.length < 2 && !list.includes(to)) list.push(to);
      };
      for (const i of items) for (const s of i.suggestIds) push(i.id, s);
      for (const p of pairs) if (available.has(p.a)) push(p.a, p.b);
      return out;
    },
    ["upsell", outletId],
    { tags: [menuTag(restaurantId)], revalidate: 3600 }
  )();
}

export function clearMenuCache(restaurantId: string) {
  revalidateTag(menuTag(restaurantId));
}

// Owner ke chalu offers — customer menu pe banner/tag ke liye (samay ka hisaab customer ke phone pe).
// Offer badle toh clearMenuCache.
export function getActiveOffers(restaurantId: string): Promise<OfferRule[]> {
  return unstable_cache(
    async () => {
      const rows = await db.offer.findMany({ where: { restaurantId, isActive: true }, orderBy: { createdAt: "asc" } });
      return rows.map(toOfferRule);
    },
    ["offers", restaurantId],
    { tags: [menuTag(restaurantId)], revalidate: 300 }
  )();
}

// "Popular" — pichhle 30 din mein sabse zyada biki 6 dishes (abhi available wali). Data kam ho toh khaali.
export function getPopularItemIds(restaurantId: string, outletId: string): Promise<string[]> {
  return unstable_cache(
    async () => {
      const since = new Date(Date.now() - 30 * 86_400_000);
      const rows = await db.$queryRaw<{ id: string; qty: number }[]>`
        SELECT i."menuItemId" AS id, SUM(i.quantity)::int AS qty
        FROM order_items i
        JOIN orders o ON o.id = i."orderId"
        JOIN menu_items m ON m.id = i."menuItemId"
        JOIN menu_categories c ON c.id = m."categoryId"
        WHERE o."restaurantId" = ${restaurantId} AND o."createdAt" >= ${since}
          AND o.status NOT IN ('CANCELLED', 'AWAITING_PAYMENT')
          AND m."outletId" = ${outletId} AND m."isAvailable" = true AND c."isActive" = true
        GROUP BY 1
        HAVING SUM(i.quantity) >= 3
        ORDER BY qty DESC
        LIMIT 6`;
      // 3 se kam dishes mein dum nahi — section mat dikhao
      return rows.length >= 3 ? rows.map((r) => r.id) : [];
    },
    ["popular", outletId],
    { tags: [menuTag(restaurantId)], revalidate: 3600 }
  )();
}
