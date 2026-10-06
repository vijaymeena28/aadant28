import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAuth } from "@/lib/api";

// GET — Saare dining areas lao
export async function GET() {
  try {
    const auth = await requireAuth("tables");
    if (auth.error) return auth.error;
    const { ctx } = auth;

    // Chuni hui branch
    const outlet = await db.outlet.findFirst({
      where: { id: ctx.outletId, restaurantId: ctx.restaurantId, isActive: true },
    });

    if (!outlet) {
      return NextResponse.json({ success: true, data: [] });
    }

    const diningAreas = await db.diningArea.findMany({
      where: { outletId: outlet.id, isActive: true },
      orderBy: { sortOrder: "asc" },
    });

    return NextResponse.json({ success: true, data: diningAreas });
  } catch (error) {
    console.error("Get dining areas error:", error);
    return NextResponse.json(
      { success: false, error: "Something went wrong" },
      { status: 500 }
    );
  }
}

// POST — Naya dining area banao
export async function POST(request: Request) {
  try {
    const auth = await requireAuth("tables");
    if (auth.error) return auth.error;
    const { ctx } = auth;

    const body = await request.json();
    const { name } = body;

    if (!name || name.trim().length < 1) {
      return NextResponse.json(
        { success: false, error: "Please enter a dining area name" },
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

    // Count existing areas for sortOrder
    const count = await db.diningArea.count({
      where: { outletId: outlet.id },
    });

    const diningArea = await db.diningArea.create({
      data: {
        outletId: outlet.id,
        name: name.trim(),
        sortOrder: count + 1,
      },
    });

    return NextResponse.json({ success: true, data: diningArea });
  } catch (error) {
    console.error("Create dining area error:", error);
    return NextResponse.json(
      { success: false, error: "Something went wrong" },
      { status: 500 }
    );
  }
}

// PATCH — Dining area rename karo
export async function PATCH(request: Request) {
  try {
    const auth = await requireAuth("tables");
    if (auth.error) return auth.error;
    const { ctx } = auth;

    const { diningAreaId, name } = await request.json();

    if (!name || !String(name).trim()) {
      return NextResponse.json({ success: false, error: "Please enter a dining area name" }, { status: 400 });
    }

    const area = await db.diningArea.findFirst({
      where: { id: diningAreaId, isActive: true, outlet: { restaurantId: ctx.restaurantId } },
    });
    if (!area) {
      return NextResponse.json({ success: false, error: "Dining area not found" }, { status: 404 });
    }

    const updated = await db.diningArea.update({
      where: { id: area.id },
      data: { name: String(name).trim() },
    });

    return NextResponse.json({ success: true, data: updated });
  } catch (error) {
    console.error("Update dining area error:", error);
    return NextResponse.json({ success: false, error: "Something went wrong" }, { status: 500 });
  }
}

// DELETE — Khaali dining area hatao (soft delete — purana data safe rahe)
export async function DELETE(request: Request) {
  try {
    const auth = await requireAuth("tables");
    if (auth.error) return auth.error;
    const { ctx } = auth;

    const diningAreaId = new URL(request.url).searchParams.get("diningAreaId");

    const area = await db.diningArea.findFirst({
      where: { id: diningAreaId || "", isActive: true, outlet: { restaurantId: ctx.restaurantId } },
      include: { _count: { select: { tables: { where: { isActive: true } } } } },
    });
    if (!area) {
      return NextResponse.json({ success: false, error: "Dining area not found" }, { status: 404 });
    }

    if (area._count.tables > 0) {
      return NextResponse.json(
        { success: false, error: "Please delete all tables in this area first" },
        { status: 400 }
      );
    }

    await db.diningArea.update({ where: { id: area.id }, data: { isActive: false } });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Delete dining area error:", error);
    return NextResponse.json({ success: false, error: "Something went wrong" }, { status: 500 });
  }
}
