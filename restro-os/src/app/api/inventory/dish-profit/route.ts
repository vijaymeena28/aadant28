import { NextResponse } from "next/server";
import { requireAuth, jsonError } from "@/lib/api";
import { INVENTORY_MANAGERS } from "@/lib/inventory";
import { startOfToday } from "@/lib/time";
import { dishProfit } from "@/lib/dish-profit";

// GET ?range=today|7d|month — har dish ka kharcha aur munafa (owner / manager)
export async function GET(request: Request) {
  try {
    const auth = await requireAuth("inventory");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    if (!INVENTORY_MANAGERS.includes(ctx.role)) return jsonError("Only the owner or manager can see reports", 403);

    const range = new URL(request.url).searchParams.get("range") || "7d";
    const today = startOfToday();
    const since =
      range === "today" ? today : range === "month" ? new Date(today.getTime() - 29 * 86400000) : new Date(today.getTime() - 6 * 86400000);

    const report = await dishProfit(ctx.outletId, since);
    return NextResponse.json({ success: true, data: { range, ...report } });
  } catch (error) {
    console.error("Dish profit error:", error);
    return jsonError("Something went wrong", 500);
  }
}
