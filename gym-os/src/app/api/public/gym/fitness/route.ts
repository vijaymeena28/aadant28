import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { jsonError } from "@/lib/api";
import { gymByCounterToken, gymBySlug, publicGym } from "@/lib/gym-public";

// Fitness Corner — gym ke "sabko dikhao" workout / diet / health tips (bina login, QR / join page se)
export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const t = url.searchParams.get("t");
    const slug = url.searchParams.get("slug");
    const gym = t ? await gymByCounterToken(t) : slug ? await gymBySlug(slug) : null;
    if (!gym) return jsonError("This page is not available", 404);
    const rows = await db.gymChart.findMany({
      where: { restaurantId: gym.id, outletId: gym.outletId, memberId: null, isPublic: true },
      orderBy: { createdAt: "asc" },
      select: { id: true, kind: true, name: true, days: true },
    });
    // Pehle workout, phir diet, phir health tips
    const order: Record<string, number> = { WORKOUT: 0, DIET: 1, TIPS: 2 };
    rows.sort((x, y) => (order[x.kind] ?? 9) - (order[y.kind] ?? 9));
    return NextResponse.json({ success: true, data: { gym: publicGym(gym), rows } });
  } catch (error) {
    console.error("Gym fitness corner error:", error);
    return jsonError("Something went wrong", 500);
  }
}
