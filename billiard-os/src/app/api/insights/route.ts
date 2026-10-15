import { NextResponse } from "next/server";
import { requireAuth, jsonError } from "@/lib/api";
import { getInsights, getRoiStats } from "@/lib/insights";

// GET — Insights page: pichhle 60 din ka analysis + is mahine ka ROI
export async function GET() {
  try {
    const auth = await requireAuth("insights");
    if (auth.error) return auth.error;
    const [insights, roi] = await Promise.all([getInsights(auth.ctx.restaurantId), getRoiStats(auth.ctx.restaurantId)]);
    return NextResponse.json({ success: true, data: { insights, roi } });
  } catch (error) {
    console.error("Insights error:", error);
    return jsonError("Something went wrong", 500);
  }
}
