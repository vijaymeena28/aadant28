import { NextResponse } from "next/server";
import { jsonError } from "@/lib/api";
import { requireAdmin } from "@/lib/admin";
import { logAdmin } from "@/lib/admin-log";
import { getSalesTerms, salesTermsSchema, saveSalesTerms } from "@/lib/sales-terms";
import { DEFAULT_SALES_TERMS, PARTNER_TYPES } from "@/lib/sales-types";

// Sales team ki terms — dono type ki (target, %, likhi hui terms). Sales person ke panel aur join form mein dikhti hain.
export async function GET() {
  try {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;
    return NextResponse.json({ success: true, data: { terms: await getSalesTerms(), defaults: DEFAULT_SALES_TERMS } });
  } catch (error) {
    console.error("Sales terms load failed:", error);
    return jsonError("Could not load the terms", 500);
  }
}

export async function PUT(request: Request) {
  try {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;
    const parsed = salesTermsSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError(parsed.error.issues[0]?.message || "Please check the terms", 400);
    await saveSalesTerms(parsed.data);
    // Poori terms record mein nahi — sirf ank
    const numbers = Object.fromEntries(PARTNER_TYPES.map((t) => [t, { ...parsed.data[t], text: undefined, textLength: parsed.data[t].text.length }]));
    await logAdmin(request, auth.admin.id, "SALES_TERMS_EDIT", "SiteSetting", "sales_terms", numbers);
    return NextResponse.json({ success: true, data: { message: "Terms saved", terms: parsed.data } });
  } catch (error) {
    console.error("Sales terms save failed:", error);
    return jsonError("Could not save the terms", 500);
  }
}
