import { NextResponse } from "next/server";
import { jsonError, requireAuth } from "@/lib/api";
import { parseDateKey } from "@/lib/hotel";
import { quoteTypes } from "@/lib/hotel/rates";

// Booking form — in dates pe har room type ka raat-raat rate (normal / weekend / tyohar) aur total
export async function GET(request: Request) {
  try {
    const auth = await requireAuth("frontdesk");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const url = new URL(request.url);
    const checkIn = parseDateKey(url.searchParams.get("checkIn"));
    const checkOut = parseDateKey(url.searchParams.get("checkOut"));
    if (!checkIn || !checkOut || checkOut <= checkIn) return jsonError("Please choose valid dates", 400);
    return NextResponse.json({ success: true, data: await quoteTypes(ctx.outletId, checkIn, checkOut) });
  } catch (error) {
    console.error("Rate quote error:", error);
    return jsonError("Something went wrong", 500);
  }
}
