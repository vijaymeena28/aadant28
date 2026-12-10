import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError } from "@/lib/api";
import { requireAdmin } from "@/lib/admin";
import { logAdmin } from "@/lib/admin-log";
import { getSocialLinks, saveSocialLinks } from "@/lib/site-settings";

// GET — abhi ka WhatsApp number / Instagram username
export async function GET() {
  try {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;
    const links = await getSocialLinks();
    return NextResponse.json({ success: true, data: { whatsapp: links.whatsapp, instagram: links.instagram } });
  } catch (error) {
    console.error("Settings load failed:", error);
    return jsonError("Could not load settings", 500);
  }
}

const schema = z.object({
  // +91, space, dash hata ke aakhri 10 ank
  whatsapp: z
    .string()
    .transform((v) => v.replace(/\D/g, "").replace(/^(91|0)(?=\d{10}$)/, ""))
    .refine((v) => /^[6-9]\d{9}$/.test(v), "Enter a valid 10-digit WhatsApp number"),
  // instagram.com/xyz link ya @xyz — dono se sirf username
  instagram: z
    .string()
    .transform((v) => v.trim().replace(/^https?:\/\/(www\.)?instagram\.com\//i, "").replace(/^@/, "").replace(/[/?#].*$/, ""))
    .refine((v) => v === "" || /^[A-Za-z0-9._]{1,30}$/.test(v), "Instagram username can only have letters, numbers, . and _"),
});

// PUT — save; website pe turant naya link
export async function PUT(request: Request) {
  try {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError(parsed.error.issues[0]?.message || "Invalid details", 400);
    await saveSocialLinks(parsed.data.whatsapp, parsed.data.instagram);
    await logAdmin(request, auth.admin.id, "SITE_SETTINGS", "SiteSetting", "social", parsed.data);
    return NextResponse.json({ success: true, data: parsed.data });
  } catch (error) {
    console.error("Settings save failed:", error);
    return jsonError("Could not save settings", 500);
  }
}
