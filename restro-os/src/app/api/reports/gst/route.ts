import { requireAuth, jsonError } from "@/lib/api";
import { buildGstWorkbook } from "@/lib/gst-report";

export const dynamic = "force-dynamic";
const ymd = /^\d{4}-\d{2}-\d{2}$/;

// GET ?from=YYYY-MM-DD&to=YYYY-MM-DD — GST / CA report Excel download (owner/manager)
export async function GET(request: Request) {
  try {
    const auth = await requireAuth("insights");
    if (auth.error) return auth.error;
    const p = new URL(request.url).searchParams;
    const from = p.get("from") || "";
    const to = p.get("to") || "";
    if (!ymd.test(from) || !ymd.test(to) || from > to) return jsonError("Pick a valid date range", 400);
    if ((Date.parse(to) - Date.parse(from)) / 86_400_000 > 370) return jsonError("Pick up to one year at a time", 400);

    const { buffer, name } = await buildGstWorkbook(auth.ctx.restaurantId, from, to, auth.ctx.outletId);
    const file = `GST-report-${name.replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "") || "restaurant"}-${from}-to-${to}.xlsx`;
    return new Response(buffer as ArrayBuffer, {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${file}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("GST report error:", error);
    return jsonError("Could not create the report", 500);
  }
}
