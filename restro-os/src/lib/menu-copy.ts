import { randomUUID } from "crypto";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";

// Nayi branch ke liye kisi branch ka poora menu copy — categories, dishes (photo, daam, Hindi naam), size, add-ons,
// recipe; "Goes well with" aur combo ki andar ki dishes naye IDs pe. Copy ke baad har branch ka menu alag badla ja sakta hai.
// Naye IDs pehle hi bana ke sab ek saath (createMany) — sainkdon chhoti queries ki jagah 5.

export async function copyMenu(fromOutletId: string, toOutletId: string) {
  const categories = await db.menuCategory.findMany({
    where: { outletId: fromOutletId },
    orderBy: { sortOrder: "asc" },
    include: {
      items: { orderBy: { sortOrder: "asc" }, include: { variants: true, addons: true } },
    },
  });
  const items = categories.flatMap((c) => c.items);
  const recipes = items.length ? await db.recipeLine.findMany({ where: { menuItemId: { in: items.map((i) => i.id) } } }) : [];

  const catId = new Map<string, string>(categories.map((c) => [c.id, randomUUID()]));
  const itemId = new Map<string, string>(items.map((i) => [i.id, randomUUID()]));

  const catRows: Prisma.MenuCategoryCreateManyInput[] = categories.map((c) => ({
    id: catId.get(c.id)!,
    outletId: toOutletId,
    name: c.name,
    nameHi: c.nameHi,
    description: c.description,
    image: c.image,
    sortOrder: c.sortOrder,
    isActive: c.isActive,
  }));

  const itemRows: Prisma.MenuItemCreateManyInput[] = items.map((it) => {
    const parts = Array.isArray(it.comboOf)
      ? (it.comboOf as { menuItemId?: string }[]).map((p) => ({ ...p, menuItemId: p.menuItemId ? itemId.get(p.menuItemId) ?? p.menuItemId : p.menuItemId }))
      : null;
    return {
      id: itemId.get(it.id)!,
      outletId: toOutletId,
      categoryId: catId.get(it.categoryId)!,
      name: it.name,
      nameHi: it.nameHi,
      description: it.description,
      descriptionHi: it.descriptionHi,
      basePrice: it.basePrice,
      image: it.image,
      foodType: it.foodType,
      isBestseller: it.isBestseller,
      isAvailable: it.isAvailable,
      sortOrder: it.sortOrder,
      spiceLevel: it.spiceLevel,
      isChefSpecial: it.isChefSpecial,
      suggestIds: it.suggestIds.map((s) => itemId.get(s)).filter((s): s is string => !!s),
      comboOf: parts ? (parts as Prisma.InputJsonValue) : Prisma.JsonNull,
    };
  });

  const variantRows: Prisma.MenuVariantCreateManyInput[] = items.flatMap((it) =>
    it.variants.map((v) => ({ menuItemId: itemId.get(it.id)!, name: v.name, price: v.price, isAvailable: v.isAvailable, sortOrder: v.sortOrder }))
  );
  const addonRows: Prisma.MenuAddonCreateManyInput[] = items.flatMap((it) =>
    it.addons.map((a) => ({ menuItemId: itemId.get(it.id)!, name: a.name, price: a.price, isAvailable: a.isAvailable, sortOrder: a.sortOrder }))
  );
  const recipeRows: Prisma.RecipeLineCreateManyInput[] = recipes.map((r) => ({ menuItemId: itemId.get(r.menuItemId)!, stockItemId: r.stockItemId, qty: r.qty }));

  await db.$transaction([
    db.menuCategory.createMany({ data: catRows }),
    db.menuItem.createMany({ data: itemRows }),
    db.menuVariant.createMany({ data: variantRows }),
    db.menuAddon.createMany({ data: addonRows }),
    db.recipeLine.createMany({ data: recipeRows }),
  ]);
  return { categories: categories.length, dishes: items.length };
}
