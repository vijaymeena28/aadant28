import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { clearMenuCache } from "@/lib/menu-cache";
import { requireAuth } from "@/lib/api";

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
    } = body;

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
        basePrice: parseFloat(basePrice),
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

    clearMenuCache(ctx.restaurantId);

    return NextResponse.json({ success: true, data: item });
  } catch (error) {
    console.error("Create item error:", error);
    return NextResponse.json(
      { success: false, error: "Something went wrong" },
      { status: 500 }
    );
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
    if (updates.basePrice !== undefined) {
      if (!isValidPrice(updates.basePrice)) {
        return NextResponse.json(
          { success: false, error: "Price must be between 0 and 1,00,000" },
          { status: 400 }
        );
      }
      allowedUpdates.basePrice = parseFloat(updates.basePrice);
    }
    if (updates.foodType) allowedUpdates.foodType = updates.foodType;

    const updated = await db.menuItem.update({
      where: { id: itemId },
      data: allowedUpdates,
      include: { variants: true, addons: true },
    });

    clearMenuCache(ctx.restaurantId);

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

    clearMenuCache(ctx.restaurantId);

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Delete item error:", error);
    return NextResponse.json(
      { success: false, error: "Something went wrong" },
      { status: 500 }
    );
  }
}