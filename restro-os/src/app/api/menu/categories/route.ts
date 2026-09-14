import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";

// GET — Saari categories lao
export async function GET() {
  try {
    const session = await getSession();
    if (!session.userId || !session.restaurantId) {
      return NextResponse.json(
        { success: false, error: "Not logged in" },
        { status: 401 }
      );
    }

    const outlet = await db.outlet.findFirst({
      where: { restaurantId: session.restaurantId, isActive: true },
    });

    if (!outlet) {
      return NextResponse.json({ success: true, data: [] });
    }

    const categories = await db.menuCategory.findMany({
      where: { outletId: outlet.id, isActive: true },
      include: {
        items: {
          orderBy: { sortOrder: "asc" },
          include: {
            variants: { orderBy: { sortOrder: "asc" } },
            addons: { orderBy: { sortOrder: "asc" } },
          },
        },
      },
      orderBy: { sortOrder: "asc" },
    });

    return NextResponse.json({ success: true, data: categories });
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
    const session = await getSession();
    if (!session.userId || !session.restaurantId) {
      return NextResponse.json(
        { success: false, error: "Not logged in" },
        { status: 401 }
      );
    }

    const body = await request.json();
    const { name, description } = body;

    if (!name || name.trim().length < 1) {
      return NextResponse.json(
        { success: false, error: "Category ka naam daalo" },
        { status: 400 }
      );
    }

    const outlet = await db.outlet.findFirst({
      where: { restaurantId: session.restaurantId, isActive: true },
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
        description: description?.trim() || null,
        sortOrder: count + 1,
      },
    });

    return NextResponse.json({ success: true, data: category });
  } catch (error) {
    console.error("Create category error:", error);
    return NextResponse.json(
      { success: false, error: "Something went wrong" },
      { status: 500 }
    );
  }
}