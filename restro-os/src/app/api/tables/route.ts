import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";

// GET — Saare dining areas + tables lao
export async function GET() {
  try {
    const session = await getSession();
    if (!session.userId || !session.restaurantId) {
      return NextResponse.json(
        { success: false, error: "Not logged in" },
        { status: 401 }
      );
    }

    // Restaurant ka outlet dhundho
    const outlet = await db.outlet.findFirst({
      where: { restaurantId: session.restaurantId, isActive: true },
    });

    if (!outlet) {
      return NextResponse.json(
        { success: false, error: "No outlet found" },
        { status: 404 }
      );
    }

    // Saare dining areas with tables
    const diningAreas = await db.diningArea.findMany({
      where: { outletId: outlet.id, isActive: true },
      include: {
        tables: {
          where: { isActive: true },
          orderBy: { label: "asc" },
        },
      },
      orderBy: { sortOrder: "asc" },
    });

    return NextResponse.json({
      success: true,
      data: { outletId: outlet.id, diningAreas },
    });
  } catch (error) {
    console.error("Get tables error:", error);
    return NextResponse.json(
      { success: false, error: "Something went wrong" },
      { status: 500 }
    );
  }
}

// POST — Naya table banao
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
    const { diningAreaId, label } = body;

    if (!diningAreaId || !label) {
      return NextResponse.json(
        { success: false, error: "Dining area aur table label daalo" },
        { status: 400 }
      );
    }

    // Verify dining area belongs to this restaurant
    const diningArea = await db.diningArea.findFirst({
      where: { id: diningAreaId },
      include: { outlet: true },
    });

    if (!diningArea || diningArea.outlet.restaurantId !== session.restaurantId) {
      return NextResponse.json(
        { success: false, error: "Invalid dining area" },
        { status: 403 }
      );
    }

    // Check duplicate label in same outlet
    const existing = await db.table.findFirst({
      where: { outletId: diningArea.outletId, label: label.trim() },
    });

    if (existing) {
      return NextResponse.json(
        { success: false, error: `Table "${label}" already exists in this outlet` },
        { status: 409 }
      );
    }

    const table = await db.table.create({
      data: {
        outletId: diningArea.outletId,
        diningAreaId,
        label: label.trim(),
      },
    });

    return NextResponse.json({ success: true, data: table });
  } catch (error) {
    console.error("Create table error:", error);
    return NextResponse.json(
      { success: false, error: "Something went wrong" },
      { status: 500 }
    );
  }
}