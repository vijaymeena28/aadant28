import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAuth } from "@/lib/api";

export async function GET() {
  try {
    const auth = await requireAuth("customers");
    if (auth.error) return auth.error;
    const { ctx } = auth;

    const customers = await db.customer.findMany({
      where: { restaurantId: ctx.restaurantId },
      orderBy: { lastVisit: "desc" },
    });

    return NextResponse.json({ success: true, data: customers });
  } catch (error) {
    console.error("Get customers error:", error);
    return NextResponse.json({ success: false, error: "Something went wrong" }, { status: 500 });
  }
}