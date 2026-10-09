import { NextResponse } from "next/server";
import { jsonError, requireAuth } from "@/lib/api";
import { hotelReport, reportRange } from "@/lib/hotel/reports";

// Reports — ?from=YYYY-MM-DD&to=YYYY-MM-DD (IST, khaali = is mahine)
export async function GET(request: Request) {
  try {
    const auth = await requireAuth("reports");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const range = reportRange(new URL(request.url));
    if (!range) return jsonError("Choose valid dates (up to one year)", 400);
    return NextResponse.json({ success: true, data: await hotelReport(ctx.outletId, range) });
  } catch (error) {
    console.error("Hotel report error:", error);
    return jsonError("Something went wrong", 500);
  }
}
