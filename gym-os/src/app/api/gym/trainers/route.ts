import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAuth, jsonError } from "@/lib/api";

// Trainer chunne ki list — HR wale staff (Attendance & Salary mein jode gaye)
export async function GET() {
  try {
    const auth = await requireAuth("members");
    if (auth.error) return auth.error;
    const rows = await db.staffMember.findMany({
      where: { restaurantId: auth.ctx.restaurantId, isActive: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true, designation: true },
    });
    return NextResponse.json({ success: true, data: rows });
  } catch (error) {
    console.error("Gym trainers GET error:", error);
    return jsonError("Something went wrong", 500);
  }
}
