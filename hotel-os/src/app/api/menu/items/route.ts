import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAuth } from "@/lib/api";
import { clearGuestPageCache } from "@/lib/hotel/guest-cache";

// Hindi naam — khaali ho toh null (customer ko English dikhega)
// Teekhapan 0–3
const spiceOf = (v: unknown) => Math.min(3, Math.max(0, Math.round(Number(v) || 0)));
const hiText = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) || null : null);
import { deleteMenuImages, isOwnMenuImage } from "@/lib/menu-images";

function isValidPrice(p: unknown) {
  const n = typeof p === "number" ? p : parseFloat(String(p));
  return Number.isFinite(n) && n >= 0 && n <= 100000;
}

// POST — Naya menu item banao
export async function POST(request: Request) {
  try {
    const auth = await requireAuth("menu");
    if (auth.error) return auth.error;
    const { ctx } = auth;

    const body = await request.json();
    const {
      categoryId,
      name,
      description,
      basePrice,
      foodType,
      isBestseller,
      variants,
      addons,
      image,
      suggestIds,
      nameHi,
      descriptionHi,
      spiceLevel,
      isChefSpecial,
    } = body;

    // Photo — sirf hamare Blob store ka, isi restaurant ke folder ka link
    if (image && (typeof image !== "string" || !isOwnMenuImage(image, ctx.restaurantId))) {
      return NextResponse.json({ success: false, error: "Invalid photo" }, { status: 400 });
    }

    if (!categoryId || !name || basePrice === undefined) {
      return NextResponse.json(
        { success: false, error: "Category, name and price are required" },
        { status: 400 }
      );
    }

    // Price hamesha 0 ya usse zyada — negative price se ulta bill banta
    const prices = [
      basePrice,
      ...(variants || []).map((v: { price: unknown }) => v.price),
      ...(addons || []).map((a: { price: unknown }) => a.price),
    ];
    if (prices.some((p) => !isValidPrice(p))) {
      return NextResponse.json(
        { success: false, error: "Price must be between 0 and 1,00,000" },
        { status: 400 }
      );
    }

    // Verify category belongs to this restaurant
    const category = await db.menuCategory.findFirst({
      where: { id: categoryId },
      include: { outlet: true },
    });

    if (!category || category.outlet.restaurantId !== ctx.restaurantId) {
      return NextResponse.json(
        { success: false, error: "Invalid category" },
        { status: 403 }
      );
    }

    const suggest = suggestIds === undefined ? [] : await cleanSuggestIds(suggestIds, category.outletId);
    if (suggest === "invalid") {
      return NextResponse.json({ success: false, error: "Invalid suggested dishes" }, { status: 400 });
    }

    const count = await db.menuItem.count({
      where: { categoryId },
    });

    // Item + variants + addons sab ek saath banao
    const item = await db.menuItem.create({
      data: {
        categoryId,
        outletId: category.outletId,
        name: name.trim(),
        description: description?.trim() || null,
        // Hindi menu (optional)
        nameHi: hiText(nameHi, 100),
        descriptionHi: hiText(descriptionHi, 300),
        spiceLevel: spiceOf(spiceLevel),
        isChefSpecial: !!isChefSpecial,
        basePrice: parseFloat(basePrice),
        image: image || null,
        suggestIds: suggest,
        foodType: foodType || "VEG",
        isBestseller: isBestseller || false,
        sortOrder: count + 1,
        variants: variants?.length
          ? {
              create: variants.map((v: any, i: number) => ({
                name: v.name.trim(),
                price: parseFloat(v.price),
                sortOrder: i + 1,
              })),
            }
          : undefined,
        addons: addons?.length
          ? {
              create: addons.map((a: any, i: number) => ({
                name: a.name.trim(),
                price: parseFloat(a.price),
                sortOrder: i + 1,
              })),
            }
          : undefined,
      },
      include: {
        variants: true,
        addons: true,
      },
    });

    clearGuestPageCache(ctx.outletId); // guest ke room page ka cache turant taaza
    return NextResponse.json({ success: true, data: item });
  } catch (error) {
    console.error("Create item error:", error);
    return NextResponse.json(
      { success: false, error: "Something went wrong" },
      { status: 500 }
    );
  }
}

// "Suggest with" (upsell) — sirf isi outlet ki dusri dishes, max 3
async function cleanSuggestIds(raw: unknown, outletId: string, selfId?: string): Promise<string[] | "invalid"> {
  if (!Array.isArray(raw)) return "invalid";
  const ids = Array.from(new Set(raw.filter((x): x is string => typeof x === "string" && x !== selfId))).slice(0, 3);
  if (ids.length === 0) return [];
  const found = await db.menuItem.findMany({ where: { id: { in: ids }, outletId }, select: { id: true } });
  return found.length === ids.length ? ids : "invalid";
}

type OptionInput = { id?: string; name: string; price: number };

function parseOptions(raw: unknown): OptionInput[] | null | "invalid" {
  if (raw === undefined) return null;
  if (!Array.isArray(raw) || raw.length > 30) return "invalid";
  const out: OptionInput[] = [];
  for (const o of raw) {
    const name = typeof o?.name === "string" ? o.name.trim() : "";
    if (!name || name.length > 100 || !isValidPrice(o?.price)) return "invalid";
    out.push({ id: typeof o.id === "string" ? o.id : undefined, name, price: parseFloat(String(o.price)) });
  }
  return out;
}

// Purane options update, naye create, hataaye gaye chhupa do (delete nahi — order history safe)
type OptionDelegate = {
  findMany(args: { where: { menuItemId: string; isAvailable: boolean } }): Promise<{ id: string }[]>;
  updateMany(args: { where: { id: string | { in: string[] }; menuItemId: string }; data: object }): Promise<unknown>;
  create(args: { data: { menuItemId: string; name: string; price: number; sortOrder: number } }): Promise<unknown>;
};

async function syncOptions(delegate: OptionDelegate, menuItemId: string, options: OptionInput[]) {
  const existing = await delegate.findMany({ where: { menuItemId, isAvailable: true } });
  const keep = new Set(options.map((o) => o.id).filter(Boolean));
  const removed = existing.map((e) => e.id).filter((id) => !keep.has(id));
  if (removed.length) {
    await delegate.updateMany({ where: { id: { in: removed }, menuItemId }, data: { isAvailable: false } });
  }
  for (const [i, o] of options.entries()) {
    if (o.id && existing.some((e) => e.id === o.id)) {
      await delegate.updateMany({
        where: { id: o.id, menuItemId },
        data: { name: o.name, price: o.price, sortOrder: i + 1 },
      });
    } else {
      await delegate.create({ data: { menuItemId, name: o.name, price: o.price, sortOrder: i + 1 } });
    }
  }
}

// PATCH — Item update karo (availability, bestseller, etc.)
export async function PATCH(request: Request) {
  try {
    const auth = await requireAuth("menu");
    if (auth.error) return auth.error;
    const { ctx } = auth;

    const body = await request.json();
    const { itemId, ...updates } = body;

    if (!itemId) {
      return NextResponse.json(
        { success: false, error: "Item ID required" },
        { status: 400 }
      );
    }

    // Verify item belongs to restaurant
    const item = await db.menuItem.findFirst({
      where: { id: itemId },
      include: { category: { include: { outlet: true } } },
    });

    if (!item || item.category.outlet.restaurantId !== ctx.restaurantId) {
      return NextResponse.json(
        { success: false, error: "Item not found" },
        { status: 404 }
      );
    }

    // Allowed fields only
    const allowedUpdates: any = {};
    if (updates.isAvailable !== undefined) allowedUpdates.isAvailable = updates.isAvailable;
    if (updates.isBestseller !== undefined) allowedUpdates.isBestseller = updates.isBestseller;
    if (updates.name) allowedUpdates.name = updates.name.trim();
    if (updates.description !== undefined) allowedUpdates.description = updates.description?.trim() || null;
    if (updates.nameHi !== undefined) allowedUpdates.nameHi = hiText(updates.nameHi, 100);
    if (updates.spiceLevel !== undefined) allowedUpdates.spiceLevel = spiceOf(updates.spiceLevel);
    if (updates.isChefSpecial !== undefined) allowedUpdates.isChefSpecial = !!updates.isChefSpecial;
    if (updates.descriptionHi !== undefined) allowedUpdates.descriptionHi = hiText(updates.descriptionHi, 300);
    if (updates.basePrice !== undefined) {
      if (!isValidPrice(updates.basePrice)) {
        return NextResponse.json(
          { success: false, error: "Price must be between 0 and 1,00,000" },
          { status: 400 }
        );
      }
      allowedUpdates.basePrice = parseFloat(updates.basePrice);
    }
    if (updates.suggestIds !== undefined) {
      const suggest = await cleanSuggestIds(updates.suggestIds, item.outletId, item.id);
      if (suggest === "invalid") {
        return NextResponse.json({ success: false, error: "Invalid suggested dishes" }, { status: 400 });
      }
      allowedUpdates.suggestIds = suggest;
    }
    if (updates.foodType) {
      if (!["VEG", "NON_VEG", "EGG"].includes(updates.foodType)) {
        return NextResponse.json({ success: false, error: "Invalid food type" }, { status: 400 });
      }
      allowedUpdates.foodType = updates.foodType;
    }
    // Photo badli/hati — naya link check, purani file baad mein Blob se hatao
    let oldImageToDelete: string | null = null;
    if (updates.image !== undefined) {
      const next = updates.image ? String(updates.image) : null;
      if (next && !isOwnMenuImage(next, ctx.restaurantId)) {
        return NextResponse.json({ success: false, error: "Invalid photo" }, { status: 400 });
      }
      allowedUpdates.image = next;
      if (item.image && item.image !== next) oldImageToDelete = item.image;
    }
    if (updates.name !== undefined && !String(updates.name).trim()) {
      return NextResponse.json({ success: false, error: "Name cannot be empty" }, { status: 400 });
    }

    // Variants/add-ons — edit form poori list bhejta hai (id wale purane, bina id ke naye)
    const variants = parseOptions(updates.variants);
    const addons = parseOptions(updates.addons);
    if (variants === "invalid" || addons === "invalid") {
      return NextResponse.json(
        { success: false, error: "Each option needs a name and a price between 0 and 1,00,000" },
        { status: 400 }
      );
    }

    const updated = await db.$transaction(async (tx) => {
      if (variants) await syncOptions(tx.menuVariant, itemId, variants);
      if (addons) await syncOptions(tx.menuAddon, itemId, addons);
      return tx.menuItem.update({
        where: { id: itemId },
        data: allowedUpdates,
        include: {
          variants: { where: { isAvailable: true }, orderBy: { sortOrder: "asc" } },
          addons: { where: { isAvailable: true }, orderBy: { sortOrder: "asc" } },
        },
      });
    });
    await deleteMenuImages([oldImageToDelete], ctx.restaurantId);

    clearGuestPageCache(ctx.outletId); // guest ke room page ka cache turant taaza
    return NextResponse.json({ success: true, data: updated });
  } catch (error) {
    console.error("Update item error:", error);
    return NextResponse.json(
      { success: false, error: "Something went wrong" },
      { status: 500 }
    );
  }
}

// DELETE — Item delete karo
export async function DELETE(request: Request) {
  try {
    const auth = await requireAuth("menu");
    if (auth.error) return auth.error;
    const { ctx } = auth;

    const { searchParams } = new URL(request.url);
    const itemId = searchParams.get("itemId");

    if (!itemId) {
      return NextResponse.json(
        { success: false, error: "Item ID required" },
        { status: 400 }
      );
    }

    const item = await db.menuItem.findFirst({
      where: { id: itemId },
      include: { category: { include: { outlet: true } } },
    });

    if (!item || item.category.outlet.restaurantId !== ctx.restaurantId) {
      return NextResponse.json(
        { success: false, error: "Item not found" },
        { status: 404 }
      );
    }

    await db.menuItem.delete({ where: { id: itemId } });
    await deleteMenuImages([item.image], ctx.restaurantId);

    clearGuestPageCache(ctx.outletId); // guest ke room page ka cache turant taaza
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Delete item error:", error);
    return NextResponse.json(
      { success: false, error: "Something went wrong" },
      { status: 500 }
    );
  }
}