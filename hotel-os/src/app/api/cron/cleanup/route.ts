import { NextResponse } from "next/server";
import { safeEqual } from "@/lib/safe-equal";
import { purgeOldIdPhotos } from "@/lib/hotel/retention";

// Roz ek baar (Vercel cron) — purani ID photos hatao. Auth: "Authorization: Bearer <CRON_SECRET>" ya ?secret=
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const given = request.headers.get("authorization")?.replace(/^Bearer /, "") || new URL(request.url).searchParams.get("secret");
  if (!secret || !safeEqual(given, secret)) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  try {
    const deleted = await purgeOldIdPhotos();
    return NextResponse.json({ success: true, data: { idPhotosDeleted: deleted } });
  } catch (error) {
    console.error("Hotel cleanup cron error:", error);
    return NextResponse.json({ success: false, error: "Cleanup failed" }, { status: 500 });
  }
}
