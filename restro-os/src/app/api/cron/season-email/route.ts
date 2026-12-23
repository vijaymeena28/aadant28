import { NextResponse } from "next/server";
import { safeEqual } from "@/lib/safe-equal";
import { sendSeasonBatch } from "@/lib/season-email";

// 70 email × 0.6 second ka gap
export const maxDuration = 60;

// Christmas + New Year offer ka email — roz subah agla batch (vercel.json). Offer ke dino ke bahar kuch nahi bhejta.
// Auth: "Authorization: Bearer <CRON_SECRET>" header, ya ?secret=<CRON_SECRET>
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const url = new URL(request.url);
  const given = request.headers.get("authorization")?.replace(/^Bearer /, "") || url.searchParams.get("secret");
  if (!secret || !safeEqual(given, secret)) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }
  try {
    const result = await sendSeasonBatch();
    return NextResponse.json({ success: result.ok, data: result });
  } catch (error) {
    console.error("Season email cron failed:", error);
    return NextResponse.json({ success: false, error: "Failed" }, { status: 500 });
  }
}
