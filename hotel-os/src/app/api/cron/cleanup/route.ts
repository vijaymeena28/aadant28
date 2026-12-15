import { NextResponse } from "next/server";
import { safeEqual } from "@/lib/safe-equal";
import { purgeOldIdPhotos } from "@/lib/hotel/retention";
import { moveOldIdPhotos, sweepOrphanIdPhotos } from "@/lib/hotel/id-photo-store";
import { db } from "@/lib/db";
import { today } from "@/lib/hotel";

// Purani photo Blob mein le jaane mein waqt lagta hai
export const maxDuration = 60;

// Roz ek baar (Vercel cron) — purani ID photos hatao, database wali Blob mein le jao. Auth: "Authorization: Bearer <CRON_SECRET>" ya ?secret=
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const given = request.headers.get("authorization")?.replace(/^Bearer /, "") || new URL(request.url).searchParams.get("secret");
  if (!secret || !safeEqual(given, secret)) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  try {
    const deleted = await purgeOldIdPhotos();
    // Purani (database wali) photo thodi thodi Blob mein taale ke saath; Blob mein bina record wali photo hatao.
    // Inki galti se 30 din wali safai na ruke — alag alag
    const moved = await moveOldIdPhotos().catch((e) => {
      console.error("Move ID photos to Blob error:", e);
      return 0;
    });
    const orphans = await sweepOrphanIdPhotos().catch((e) => {
      console.error("Sweep orphan ID photos error:", e);
      return 0;
    });
    // OTA par ginti (haath wali) — beete dinon ki zaroorat nahi
    const oldCounts = await db.otaCount.deleteMany({ where: { date: { lt: today() } } }).then((r) => r.count).catch((e) => {
      console.error("Old OTA room counts cleanup error:", e);
      return 0;
    });
    return NextResponse.json({ success: true, data: { idPhotosDeleted: deleted, idPhotosMovedToBlob: moved, orphanBlobPhotosDeleted: orphans, oldRoomCountsDeleted: oldCounts } });
  } catch (error) {
    console.error("Hotel cleanup cron error:", error);
    return NextResponse.json({ success: false, error: "Cleanup failed" }, { status: 500 });
  }
}
