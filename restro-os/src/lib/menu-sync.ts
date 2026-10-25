import { randomUUID } from "crypto";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";

// "Menu sab branches mein bhejo" — ek branch ka menu baaki branches mein, dish/category ke NAAM se milake.
// Nayi dishes / categories hamesha; daam aur baaki details owner chune toh. Kuch delete nahi hota,
// aur "available / out of stock" har branch ka apna rehta hai. Daam ke badlav price history mein (Undo).

export interface SyncOptions {
  restaurantId: string;
  fromOutletId: string;
  toOutletIds: string[];
  prices: boolean;
  details: boolean;
}

export interface PriceDiff {
  kind: "item" | "variant" | "addon";
  id: string;
  name: string;
  before: number;
  after: number;
}

export interface BranchPlan {
  outletId: string;
  name: string;
  newCategories: string[];
  newDishes: string[];
  priceChanges: PriceDiff[];
  detailChanges: string[];
  // Sirf is branch mein — chhedi nahi jaati
  onlyHere: number;
  ops: {
    categories: Prisma.MenuCategoryCreateManyInput[];
    items: Prisma.MenuItemCreateManyInput[];
    variants: Prisma.MenuVariantCreateManyInput[];
    addons: Prisma.MenuAddonCreateManyInput[];
    recipes: Prisma.RecipeLineCreateManyInput[];
    itemUpdates: { id: string; data: Prisma.MenuItemUncheckedUpdateInput }[];
    variantUpdates: { id: string; price: Prisma.Decimal }[];
    addonUpdates: { id: string; price: Prisma.Decimal }[];
  };
}

const key = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();
const num = (v: Prisma.Decimal | number) => Number(v);
const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

const menuSelect = {
  id: true,
  name: true,
  nameHi: true,
  description: true,
  image: true,
  sortOrder: true,
  isActive: true,
  items: {
    orderBy: { sortOrder: "asc" },
    include: { variants: { orderBy: { sortOrder: "asc" } }, addons: { orderBy: { sortOrder: "asc" } } },
  },
} satisfies Prisma.MenuCategorySelect;

type Cat = Prisma.MenuCategoryGetPayload<{ select: typeof menuSelect }>;
type Item = Cat["items"][number];

function loadMenu(outletId: string) {
  return db.menuCategory.findMany({ where: { outletId }, orderBy: { sortOrder: "asc" }, select: menuSelect });
}

// Ek branch ke liye kya-kya badlega (DB ko haath nahi)
function planBranch(
  source: Cat[],
  recipes: { menuItemId: string; stockItemId: string; qty: Prisma.Decimal }[],
  target: Cat[],
  outlet: { id: string; name: string },
  opts: Pick<SyncOptions, "prices" | "details">
): BranchPlan {
  const plan: BranchPlan = {
    outletId: outlet.id,
    name: outlet.name,
    newCategories: [],
    newDishes: [],
    priceChanges: [],
    detailChanges: [],
    onlyHere: 0,
    ops: { categories: [], items: [], variants: [], addons: [], recipes: [], itemUpdates: [], variantUpdates: [], addonUpdates: [] },
  };

  const targetCat = new Map<string, string>();
  for (const c of target) if (!targetCat.has(key(c.name))) targetCat.set(key(c.name), c.id);
  const targetItem = new Map<string, Item>();
  for (const c of target) for (const i of c.items) if (!targetItem.has(key(i.name))) targetItem.set(key(i.name), i);

  // 1. Categories — jo nahi hai woh banao
  for (const c of source) {
    if (targetCat.has(key(c.name))) continue;
    const id = randomUUID();
    targetCat.set(key(c.name), id);
    plan.newCategories.push(c.name);
    plan.ops.categories.push({ id, outletId: outlet.id, name: c.name, nameHi: c.nameHi, description: c.description, image: c.image, sortOrder: c.sortOrder, isActive: c.isActive });
  }

  // 2. Source dish → target dish id (purani mili ya nayi) — "Goes well with" aur combo ke liye
  const srcItems: { cat: Cat; item: Item }[] = [];
  const seen = new Set<string>();
  for (const c of source) {
    for (const i of c.items) {
      if (seen.has(key(i.name))) continue;
      seen.add(key(i.name));
      srcItems.push({ cat: c, item: i });
    }
  }
  const mapId = new Map<string, string>();
  for (const { item } of srcItems) mapId.set(item.id, targetItem.get(key(item.name))?.id ?? randomUUID());
  const mapSuggest = (ids: string[]) => ids.map((s) => mapId.get(s)).filter((s): s is string => !!s);
  const mapCombo = (combo: Prisma.JsonValue) =>
    Array.isArray(combo)
      ? ((combo as { menuItemId?: string }[]).map((p) => ({ ...p, menuItemId: p.menuItemId ? mapId.get(p.menuItemId) ?? p.menuItemId : p.menuItemId })) as Prisma.InputJsonValue)
      : Prisma.JsonNull;

  for (const { cat, item: s } of srcItems) {
    const t = targetItem.get(key(s.name));
    const catId = targetCat.get(key(cat.name))!;

    // 3a. Nayi dish — poori copy (size, add-on, recipe)
    if (!t) {
      const id = mapId.get(s.id)!;
      plan.newDishes.push(s.name);
      plan.ops.items.push({
        id,
        outletId: outlet.id,
        categoryId: catId,
        name: s.name,
        nameHi: s.nameHi,
        description: s.description,
        descriptionHi: s.descriptionHi,
        basePrice: s.basePrice,
        image: s.image,
        foodType: s.foodType,
        isBestseller: s.isBestseller,
        isAvailable: s.isAvailable,
        sortOrder: s.sortOrder,
        spiceLevel: s.spiceLevel,
        isChefSpecial: s.isChefSpecial,
        suggestIds: mapSuggest(s.suggestIds),
        comboOf: mapCombo(s.comboOf),
      });
      for (const v of s.variants) plan.ops.variants.push({ menuItemId: id, name: v.name, price: v.price, isAvailable: v.isAvailable, sortOrder: v.sortOrder });
      for (const a of s.addons) plan.ops.addons.push({ menuItemId: id, name: a.name, price: a.price, isAvailable: a.isAvailable, sortOrder: a.sortOrder });
      for (const r of recipes) if (r.menuItemId === s.id) plan.ops.recipes.push({ menuItemId: id, stockItemId: r.stockItemId, qty: r.qty });
      continue;
    }

    // 3b. Pehle se hai — daam
    const tVariant = new Map(t.variants.map((v) => [key(v.name), v]));
    const tAddon = new Map(t.addons.map((a) => [key(a.name), a]));
    if (opts.prices) {
      if (num(s.basePrice) !== num(t.basePrice)) {
        plan.priceChanges.push({ kind: "item", id: t.id, name: s.name, before: num(t.basePrice), after: num(s.basePrice) });
        plan.ops.itemUpdates.push({ id: t.id, data: { basePrice: s.basePrice } });
      }
      for (const v of s.variants) {
        const tv = tVariant.get(key(v.name));
        if (tv && num(tv.price) !== num(v.price)) {
          plan.priceChanges.push({ kind: "variant", id: tv.id, name: `${s.name} (${v.name})`, before: num(tv.price), after: num(v.price) });
          plan.ops.variantUpdates.push({ id: tv.id, price: v.price });
        }
      }
      for (const a of s.addons) {
        const ta = tAddon.get(key(a.name));
        if (ta && num(ta.price) !== num(a.price)) {
          plan.priceChanges.push({ kind: "addon", id: ta.id, name: `${s.name} + ${a.name}`, before: num(ta.price), after: num(a.price) });
          plan.ops.addonUpdates.push({ id: ta.id, price: a.price });
        }
      }
    }

    // 3c. Baaki details — photo, description, Hindi, veg, spice, category, combo, naye size / add-on
    if (opts.details) {
      const want: Prisma.MenuItemUncheckedUpdateInput = {};
      const fields = ["nameHi", "description", "descriptionHi", "image", "foodType", "spiceLevel", "isChefSpecial", "isBestseller"] as const;
      for (const f of fields) if (!same(s[f], t[f])) (want as Record<string, unknown>)[f] = s[f];
      if (catId !== t.categoryId) want.categoryId = catId;
      const suggest = mapSuggest(s.suggestIds);
      if (!same(suggest, t.suggestIds)) want.suggestIds = suggest;
      const combo = mapCombo(s.comboOf);
      if (!same(combo === Prisma.JsonNull ? null : combo, t.comboOf)) want.comboOf = combo;
      const newVariants = s.variants.filter((v) => !tVariant.has(key(v.name)));
      const newAddons = s.addons.filter((a) => !tAddon.has(key(a.name)));
      for (const v of newVariants) plan.ops.variants.push({ menuItemId: t.id, name: v.name, price: v.price, isAvailable: v.isAvailable, sortOrder: v.sortOrder });
      for (const a of newAddons) plan.ops.addons.push({ menuItemId: t.id, name: a.name, price: a.price, isAvailable: a.isAvailable, sortOrder: a.sortOrder });
      if (Object.keys(want).length || newVariants.length || newAddons.length) {
        plan.detailChanges.push(s.name);
        if (Object.keys(want).length) {
          // Daam wala update bhi isi dish pe ho toh ek hi update
          const existing = plan.ops.itemUpdates.find((u) => u.id === t.id);
          if (existing) Object.assign(existing.data, want);
          else plan.ops.itemUpdates.push({ id: t.id, data: want });
        }
      }
    }
  }

  plan.onlyHere = [...targetItem.keys()].filter((k) => !seen.has(k)).length;
  return plan;
}

export async function planMenuSync(o: SyncOptions) {
  const outlets = await db.outlet.findMany({ where: { restaurantId: o.restaurantId }, select: { id: true, name: true } });
  const from = outlets.find((x) => x.id === o.fromOutletId);
  const targets = outlets.filter((x) => o.toOutletIds.includes(x.id) && x.id !== o.fromOutletId);
  if (!from || !targets.length || targets.length !== new Set(o.toOutletIds.filter((id) => id !== o.fromOutletId)).size) return null;

  const source = await loadMenu(from.id);
  const srcIds = source.flatMap((c) => c.items.map((i) => i.id));
  const recipes = srcIds.length ? await db.recipeLine.findMany({ where: { menuItemId: { in: srcIds } } }) : [];
  const plans = await Promise.all(targets.map(async (t) => planBranch(source, recipes, await loadMenu(t.id), t, o)));
  return { from, plans };
}

// Lagao — har branch ek transaction mein; daam ke badlav ek price-history entry mein (Undo)
export async function applyMenuSync(o: SyncOptions, userId: string) {
  const planned = await planMenuSync(o);
  if (!planned) return null;
  const { from, plans } = planned;

  for (const p of plans) {
    const { ops } = p;
    await db.$transaction(
      [
        ops.categories.length ? db.menuCategory.createMany({ data: ops.categories }) : null,
        ops.items.length ? db.menuItem.createMany({ data: ops.items }) : null,
        ops.variants.length ? db.menuVariant.createMany({ data: ops.variants }) : null,
        ops.addons.length ? db.menuAddon.createMany({ data: ops.addons }) : null,
        ops.recipes.length ? db.recipeLine.createMany({ data: ops.recipes }) : null,
        ...ops.itemUpdates.map((u) => db.menuItem.update({ where: { id: u.id }, data: u.data })),
        ...ops.variantUpdates.map((u) => db.menuVariant.update({ where: { id: u.id }, data: { price: u.price } })),
        ...ops.addonUpdates.map((u) => db.menuAddon.update({ where: { id: u.id }, data: { price: u.price } })),
      ].filter((x): x is NonNullable<typeof x> => x !== null)
    );
  }

  const prices = plans.flatMap((p) => p.priceChanges);
  if (prices.length) {
    await db.priceChange.create({
      data: {
        restaurantId: o.restaurantId,
        summary: `Menu sync from ${from.name} to ${plans.map((p) => p.name).join(", ")}`,
        changes: prices.map(({ kind, id, before, after }) => ({ kind, id, before, after })),
        createdBy: userId,
      },
    });
  }
  return { from, plans };
}
