import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError } from "@/lib/api";
import { requireAdmin } from "@/lib/admin";
import { logAdmin } from "@/lib/admin-log";
import { rateLimit } from "@/lib/rate-limit";
import { DemoError, refreshDemo } from "@/lib/demo-data";

// Poora sample data dobara banta hai — kuch second lagte hain
export const maxDuration = 60;

const schema = z.object({ product: z.enum(["RESTAURANT", "HOTEL", "BILLIARD", "GYM"]) });

// POST — ek app ka demo banao (pehli baar) ya uska data naya karo. Sirf demo business chhoota hai.
export async function POST(request: Request) {
  try {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError("Invalid request", 400);
    if (!(await rateLimit(`demo-refresh:${auth.admin.id}`, 20, 15 * 60_000))) return jsonError("Too many refreshes. Please wait a few minutes.", 429);
    await refreshDemo(parsed.data.product);
    await logAdmin(request, auth.admin.id, "DEMO_REFRESH", "DemoBusiness", parsed.data.product);
    return NextResponse.json({ success: true, data: { refreshedAt: new Date() } });
  } catch (error) {
    if (error instanceof DemoError) return jsonError(error.message, 409);
    console.error("Demo refresh failed:", error);
    return jsonError("Could not refresh the demo. Nothing was changed. Please try again.", 500);
  }
}
