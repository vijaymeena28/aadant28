import { unstable_cache, revalidateTag } from "next/cache";
import { db } from "@/lib/db";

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

export function clearMenuCache(restaurantId: string) {
  revalidateTag(menuTag(restaurantId));
}
