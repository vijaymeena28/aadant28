import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";

// GET — Saare dining areas lao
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
    const session = await getSession();
    if (!session.userId || !session.restaurantId) {
      return NextResponse.json(
        { success: false, error: "Not logged in" },
        { status: 401 }
      );
    }

    const body = await request.json();
    const { name } = body;

    if (!name || name.trim().length < 1) {
      return NextResponse.json(
        { success: false, error: "Dining area ka naam daalo" },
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