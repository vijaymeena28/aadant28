import { jsonError, requireAuth } from "@/lib/api";
import { buildHotelExport } from "@/lib/data-export";
import { reportRange } from "@/lib/hotel/reports";

export const dynamic = "force-dynamic";
// Bade hotel ka saal bhar ka data — thoda waqt lag sakta hai
export const maxDuration = 60;

// GET ?from=YYYY-MM-DD&to=YYYY-MM-DD — "Download your data" Excel (sirf owner)
export async function GET(request: Request) {
  try {
    const auth = await requireAuth("export");
    if (auth.error) return auth.error;
    const range = reportRange(new URL(request.url));
    if (!range) return jsonError("Choose valid dates (up to one year)", 400);

    const { buffer, name } = await buildHotelExport(auth.ctx.restaurantId, auth.ctx.outletId, range.from, range.to);
    const file = `AADANT28-hotel-data-${name.replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "") || "hotel"}-${range.from}-to-${range.to}.xlsx`;
    return new Response(buffer as ArrayBuffer, {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${file}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("Hotel data export error:", error);
    return jsonError("Could not create the file", 500);
  }
}
