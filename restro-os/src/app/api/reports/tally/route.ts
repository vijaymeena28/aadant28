import { requireAuth, jsonError } from "@/lib/api";
import { buildTallyXml } from "@/lib/tally-export";

export const dynamic = "force-dynamic";
const ymd = /^\d{4}-\d{2}-\d{2}$/;

// GET ?from=YYYY-MM-DD&to=YYYY-MM-DD — Tally import (XML) download (owner/manager)
export async function GET(request: Request) {
  try {
    const auth = await requireAuth("insights");
    if (auth.error) return auth.error;
    const p = new URL(request.url).searchParams;
    const from = p.get("from") || "";
    const to = p.get("to") || "";
    if (!ymd.test(from) || !ymd.test(to) || from > to) return jsonError("Pick a valid date range", 400);
    if ((Date.parse(to) - Date.parse(from)) / 86_400_000 > 370) return jsonError("Pick up to one year at a time", 400);

    const { xml, name } = await buildTallyXml(auth.ctx.restaurantId, from, to, auth.ctx.outletId);
    const file = `Tally-${name.replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "") || "restaurant"}-${from}-to-${to}.xml`;
    return new Response(xml, {
      headers: {
        "Content-Type": "application/xml; charset=utf-8",
        "Content-Disposition": `attachment; filename="${file}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("Tally export error:", error);
    return jsonError("Could not create the Tally file", 500);
  }
}
