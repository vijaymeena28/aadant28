import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { jsonError } from "@/lib/api";
import { gymInfo } from "@/lib/gym-public";

// Staff check-in QR — kaunsa gym (naam / logo). Check-in khud login se hota hai (/api/hr/attendance)
export async function GET(request: Request) {
  try {
    const t = new URL(request.url).searchParams.get("t") || "";
    const s = t.length >= 8 ? await db.gymSettings.findFirst({ where: { staffToken: t }, select: { restaurantId: true } }) : null;
    const gym = s ? await gymInfo(s.restaurantId) : null;
    if (!gym) return jsonError("This staff QR is not valid any more. Ask the owner for the new one.", 404);
    return NextResponse.json({ success: true, data: { name: gym.name, logo: gym.logo } });
  } catch (error) {
    console.error("Staff QR GET error:", error);
    return jsonError("Something went wrong", 500);
  }
}
