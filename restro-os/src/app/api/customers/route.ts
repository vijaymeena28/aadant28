import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";

export async function GET() {
  try {
    const session = await getSession();
    if (!session.userId || !session.restaurantId) {
      return NextResponse.json({ success: false, error: "Not logged in" }, { status: 401 });
    }

    const customers = await db.customer.findMany({
      where: { restaurantId: session.restaurantId },
      orderBy: { lastVisit: "desc" },
    });

    return NextResponse.json({ success: true, data: customers });
  } catch (error) {
    console.error("Get customers error:", error);
    return NextResponse.json({ success: false, error: "Something went wrong" }, { status: 500 });
  }
}