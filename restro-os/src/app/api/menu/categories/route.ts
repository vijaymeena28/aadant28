import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { clearMenuCache } from "@/lib/menu-cache";
import { requireAuth } from "@/lib/api";

// Hindi naam — khaali ho toh null (customer ko English dikhega)
const hiText = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) || null : null);
import { deleteMenuImages } from "@/lib/menu-images";
import { cleanStation } from "@/lib/kitchen-stations";

// GET — Saari categories lao
export async function GET() {
  try {
    const auth = await requireAuth("menu");
    if (auth.error) return auth.error;
    const { ctx } = auth;

    // Chuni hui branch
    const outlet = await db.outlet.findFirst({
      where: { id: ctx.outletId, restaurantId: ctx.restaurantId, isActive: true },
    });

    if (!outlet) {
      return NextResponse.json({ success: true, data: [], restaurantId: ctx.restaurantId });
    }

    const categories = await db.menuCategory.findMany({
      where: { outletId: outlet.id, isActive: true },
      include: {
        items: {
          orderBy: { sortOrder: "asc" },
          include: {
            // Edit mein hataaye gaye options chhupe rehte hain (purane orders ke liye row rehti hai)
            variants: { where: { isAvailable: true }, orderBy: { sortOrder: "asc" } },
            addons: { where: { isAvailable: true }, orderBy: { sortOrder: "asc" } },
          },
        },
      },
      orderBy: { sortOrder: "asc" },
    });

    // restaurantId — photo upload folder ke liye (alag /api/auth/me call nahi)
    return NextResponse.json({ success: true, data: categories, restaurantId: ctx.restaurantId });
  } catch (error) {
    console.error("Get categories error:", error);
    return NextResponse.json(
      { success: false, error: "Something went wrong" },
      { status: 500 }
    );
  }
}

// POST — Nayi category banao
export async function POST(request: Request) {
  try {
    const auth = await requireAuth("menu");
    if (auth.error) return auth.error;
    const { ctx } = auth;

    const body = await request.json();
    const { name, description, nameHi, station } = body;

    if (!name || name.trim().length < 1) {
      return NextResponse.json(
        { success: false, error: "Please enter a category name" },
        { status: 400 }
      );
    }

    // Chuni hui branch
    const outlet = await db.outlet.findFirst({
      where: { id: ctx.outletId, restaurantId: ctx.restaurantId, isActive: true },
    });

    if (!outlet) {
      return NextResponse.json(
        { success: false, error: "No outlet found" },
        { status: 404 }
      );
    }

    const count = await db.menuCategory.count({
      where: { outletId: outlet.id },
    });

    const category = await db.menuCategory.create({
      data: {
        outletId: outlet.id,
        name: name.trim(),
        nameHi: hiText(nameHi, 60),
        description: description?.trim() || null,
        station: cleanStation(station),
        sortOrder: count + 1,
      },
    });

    clearMenuCache(ctx.restaurantId);

    return NextResponse.json({ success: true, data: category });
  } catch (error) {
    console.error("Create category error:", error);
    return NextResponse.json(
      { success: false, error: "Something went wrong" },
      { status: 500 }
    );
  }
}

// PATCH — Category rename karo
export async function PATCH(request: Request) {
  try {
    const auth = await requireAuth("menu");
    if (auth.error) return auth.error;
    const { ctx } = auth;

    const { categoryId, name, description, nameHi, station } = await request.json();

    const category = await db.menuCategory.findFirst({
      where: { id: categoryId, outlet: { restaurantId: ctx.restaurantId } },
    });
    if (!category) {
      return NextResponse.json({ success: false, error: "Category not found" }, { status: 404 });
    }

    if (name !== undefined && !String(name).trim()) {
      return NextResponse.json({ success: false, error: "Please enter a category name" }, { status: 400 });
    }

    const updated = await db.menuCategory.update({
      where: { id: category.id },
      data: {
        name: name !== undefined ? String(name).trim() : undefined,
        description: description !== undefined ? String(description).trim() || null : undefined,
        nameHi: nameHi !== undefined ? hiText(nameHi, 60) : undefined,
        // Kitchen station — khaali = main kitchen
        station: station !== undefined ? cleanStation(station) : undefined,
      },
    });

    clearMenuCache(ctx.restaurantId);

    return NextResponse.json({ success: true, data: updated });
  } catch (error) {
    console.error("Update category error:", error);
    return NextResponse.json({ success: false, error: "Something went wrong" }, { status: 500 });
  }
}

// DELETE — Category + uske saare items delete
// Purane orders pe asar nahi — order mein item ka naam/price copy hota hai
export async function DELETE(request: Request) {
  try {
    const auth = await requireAuth("menu");
    if (auth.error) return auth.error;
    const { ctx } = auth;

    const categoryId = new URL(request.url).searchParams.get("categoryId");

    const category = await db.menuCategory.findFirst({
      where: { id: categoryId || "", outlet: { restaurantId: ctx.restaurantId } },
    });
    if (!category) {
      return NextResponse.json({ success: false, error: "Category not found" }, { status: 404 });
    }

    // Category ke saath items bhi jaate hain — unki photos bhi Blob se hatao
    const photos = await db.menuItem.findMany({
      where: { categoryId: category.id, image: { not: null } },
      select: { image: true },
    });
    await db.menuCategory.delete({ where: { id: category.id } });

    clearMenuCache(ctx.restaurantId);
    await deleteMenuImages(photos.map((p) => p.image), ctx.restaurantId);

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Delete category error:", error);
    return NextResponse.json({ success: false, error: "Something went wrong" }, { status: 500 });
  }
}
