import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { jsonError } from "@/lib/api";
import { requireAdmin } from "@/lib/admin";
import { logAdmin } from "@/lib/admin-log";
import { CONTACT_STATUSES } from "@/lib/contact";

// GET — website ke Contact Us requests (naye pehle)
export async function GET(request: Request) {
  try {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;
    // ?count=1 — admin menu ke badge ke liye sirf naye requests ki ginti
    if (new URL(request.url).searchParams.get("count")) {
      const count = await db.contactRequest.count({ where: { status: "NEW" } });
      return NextResponse.json({ success: true, data: { count } });
    }
    const requests = await db.contactRequest.findMany({ orderBy: { createdAt: "desc" }, take: 300 });
    return NextResponse.json({ success: true, data: requests });
  } catch (error) {
    console.error("Enquiries load failed:", error);
    return jsonError("Could not load enquiries", 500);
  }
}

const patchSchema = z.object({ id: z.string().uuid(), status: z.enum(CONTACT_STATUSES) });

// PATCH — New / Contacted / Closed
export async function PATCH(request: Request) {
  try {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;
    const parsed = patchSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError("Invalid request", 400);
    const updated = await db.contactRequest.updateMany({ where: { id: parsed.data.id }, data: { status: parsed.data.status } });
    if (!updated.count) return jsonError("Enquiry not found", 404);
    await logAdmin(request, auth.admin.id, "ENQUIRY_STATUS", "ContactRequest", parsed.data.id, { status: parsed.data.status });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Enquiry update failed:", error);
    return jsonError("Could not update", 500);
  }
}
