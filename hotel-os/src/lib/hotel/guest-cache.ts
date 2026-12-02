import { unstable_cache, revalidateTag } from "next/cache";
import { db } from "@/lib/db";

// Room QR page ("May I help you?") ka woh hissa jo har guest ke liye same hai aur kam badalta hai —
// WiFi / reception info, free items, restaurant ka menu. Har baar page khulne / refresh pe DB se poora menu na aaye.
// Staff inme se kuch badle (Guest info, Room service setup, Menu) toh clearGuestPageCache turant purana hata deta hai; warna max 5 min.
// Bill, requests, kaun ruka hai — ye kabhi cache nahi (route mein seedha DB se).
// Order ka daam hamesha DB se dobara nikalta hai (route ka POST), cache wala daam sirf dikhane ke liye.

const tag = (outletId: string) => `guest-page:${outletId}`;

export function getRoomPageData(outletId: string) {
  return unstable_cache(
    async () => {
      const [info, freeItems, menu] = await Promise.all([
        db.guestInfo.findUnique({
          where: { outletId },
          select: { wifiName: true, wifiPassword: true, whatsappNumber: true, receptionPhone: true, reviewUrl: true, infoText: true, emergency: true },
        }),
        db.serviceItem.findMany({
          where: { outletId, kind: "FREE", isActive: true },
          orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
          select: { id: true, name: true, maxQty: true },
        }),
        // Hotel ke restaurant ka menu (Menu page) — sirf chalu category / item / variant / add-on
        db.menuCategory.findMany({
          where: { outletId, isActive: true },
          orderBy: { sortOrder: "asc" },
          select: {
            id: true,
            name: true,
            items: {
              where: { isAvailable: true },
              orderBy: { sortOrder: "asc" },
              select: {
                id: true,
                name: true,
                description: true,
                basePrice: true,
                image: true,
                foodType: true,
                isBestseller: true,
                spiceLevel: true,
                variants: { where: { isAvailable: true }, orderBy: { sortOrder: "asc" }, select: { id: true, name: true, price: true } },
                addons: { where: { isAvailable: true }, orderBy: { sortOrder: "asc" }, select: { id: true, name: true, price: true } },
              },
            },
          },
        }),
      ]);
      // Cache mein seedha saada data (Decimal → number) — jaisa guest ke page ko chahiye
      return {
        info,
        freeItems,
        menu: menu
          .filter((c) => c.items.length > 0)
          .map((c) => ({
            id: c.id,
            name: c.name,
            items: c.items.map((i) => ({
              id: i.id,
              name: i.name,
              description: i.description,
              price: Number(i.basePrice),
              image: i.image,
              foodType: i.foodType,
              isBestseller: i.isBestseller,
              spiceLevel: i.spiceLevel,
              variants: i.variants.map((v) => ({ id: v.id, name: v.name, price: Number(v.price) })),
              addons: i.addons.map((a) => ({ id: a.id, name: a.name, price: Number(a.price) })),
            })),
          })),
      };
    },
    ["room-page", outletId],
    { tags: [tag(outletId)], revalidate: 300 }
  )();
}

export function clearGuestPageCache(outletId: string) {
  revalidateTag(tag(outletId));
}
