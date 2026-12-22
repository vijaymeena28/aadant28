import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { jsonError, requireAuth } from "@/lib/api";
import { blobConfigured } from "@/lib/menu-images";
import { listOutlets } from "@/lib/outlets";
import { sitePreview } from "@/lib/site-preview";
import { refreshSite, sitePath } from "@/lib/my-site";
import { SITE_ABOUT_MAX, SITE_MAX_PHOTOS, SITE_TAGLINE_MAX, SITE_TIMINGS_MAX, isMapUrl, isOwnSitePhoto, isSiteTheme, siteNameProblem, siteThemeKey, suggestSiteName, TABLE_DEPOSIT_MAX } from "@/lib/my-site-rules";
import { getPaymentSettings } from "@/lib/payments";
import { onlineMode } from "@/lib/site-checkout";

// "My Website" screen — restaurant ki apni site ki jaankari. Abhi sirf preview wale restaurants (lib/site-preview.ts).
const NOT_ON = "Your website is not available on this account yet.";

// Link ka shuru — live: https://www.aadant28.in
function origin(request: Request) {
  return (process.env.NEXT_PUBLIC_APP_URL || new URL(request.url).origin).replace(/\/$/, "");
}

export async function GET(request: Request) {
  try {
    const auth = await requireAuth("settings");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    if (!(await sitePreview(ctx.restaurantId))) return jsonError(NOT_ON, 404);

    const outlets = await listOutlets(ctx.restaurantId);
    const [site, restaurant, photos] = await Promise.all([
      db.businessSite.findUnique({ where: { restaurantId: ctx.restaurantId } }),
      db.restaurant.findUnique({ where: { id: ctx.restaurantId }, select: { name: true } }),
      db.sitePhoto.findMany({ where: { restaurantId: ctx.restaurantId }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }], select: { id: true, url: true, caption: true } }),
    ]);
    return NextResponse.json({
      success: true,
      data: {
        saved: !!site,
        name: site?.name ?? suggestSiteName(restaurant?.name ?? ""),
        published: site?.published ?? false,
        tagline: site?.tagline ?? "",
        about: site?.about ?? "",
        timings: site?.timings ?? "",
        mapUrl: site?.mapUrl ?? "",
        coverUrl: site?.coverUrl ?? null,
        tableBooking: site?.tableBooking ?? true,
        theme: siteThemeKey(site?.theme),
        takeaway: site?.takeaway ?? false,
        payAtPickup: site?.payAtPickup ?? false,
        tableDeposit: Number(site?.tableDeposit ?? 0),
        tableDepositMax: TABLE_DEPOSIT_MAX,
        // Online payment juda hai? (Dashboard → Payments mein apna Razorpay)
        payReady: !!onlineMode(await getPaymentSettings(ctx.restaurantId)),
        photos,
        // Site ka pata — "<origin>/site/" + name
        linkBase: `${origin(request)}${sitePath("")}`,
        maxPhotos: SITE_MAX_PHOTOS,
        restaurantId: ctx.restaurantId,
        photoStorageReady: blobConfigured(),
        mainBranch: outlets[0]?.name ?? null,
        branches: outlets.length,
      },
    });
  } catch (error) {
    console.error("Get site error:", error);
    return jsonError("Something went wrong", 500);
  }
}

const schema = z.object({
  name: z.string().trim().toLowerCase().max(40),
  published: z.boolean(),
  tagline: z.string().trim().max(SITE_TAGLINE_MAX, `The one line can be at most ${SITE_TAGLINE_MAX} letters`),
  about: z.string().trim().max(SITE_ABOUT_MAX, `About can be at most ${SITE_ABOUT_MAX} letters`),
  timings: z.string().trim().max(SITE_TIMINGS_MAX, `Opening hours can be at most ${SITE_TIMINGS_MAX} letters`),
  mapUrl: z.string().trim().max(500),
  coverUrl: z.string().max(500).nullable(),
  tableBooking: z.boolean(),
  // Site ka rang — purana khula page ye na bheje toh jo hai wahi rahe
  theme: z.string().max(20).optional(),
  // Parcel order + table ki booking rakam — purana khula page na bheje toh jo hai wahi rahe
  takeaway: z.boolean().optional(),
  payAtPickup: z.boolean().optional(),
  tableDeposit: z.number().min(0).max(TABLE_DEPOSIT_MAX, `The booking amount can be at most ₹${TABLE_DEPOSIT_MAX}`).optional(),
});

export async function PATCH(request: Request) {
  try {
    const auth = await requireAuth("settings");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    if (!(await sitePreview(ctx.restaurantId))) return jsonError(NOT_ON, 404);

    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError(parsed.error.issues[0]?.message || "Invalid details", 400);
    const d = parsed.data;

    const problem = siteNameProblem(d.name);
    if (problem) return jsonError(problem, 400);
    if (d.mapUrl && !isMapUrl(d.mapUrl)) return jsonError("Paste a Google Maps link (it starts with https://maps.app.goo.gl/ or https://www.google.com/maps)", 400);
    // Cover = site ki photos mein se ek
    if (d.coverUrl && !(isOwnSitePhoto(d.coverUrl, ctx.restaurantId) && (await db.sitePhoto.findFirst({ where: { restaurantId: ctx.restaurantId, url: d.coverUrl }, select: { id: true } })))) {
      return jsonError("Please choose the cover photo again", 400);
    }

    const current = await db.businessSite.findUnique({ where: { restaurantId: ctx.restaurantId } });
    if (current?.name !== d.name) {
      const taken = await db.businessSite.findUnique({ where: { name: d.name }, select: { restaurantId: true } });
      if (taken && taken.restaurantId !== ctx.restaurantId) return jsonError("This name is already taken. Please choose another one.", 409);
    }

    const data = { name: d.name, published: d.published, tagline: d.tagline || null, about: d.about || null, timings: d.timings || null, mapUrl: d.mapUrl || null, coverUrl: d.coverUrl, tableBooking: d.tableBooking, ...(isSiteTheme(d.theme) ? { theme: d.theme } : {}),
      ...(d.takeaway !== undefined ? { takeaway: d.takeaway } : {}),
      ...(d.payAtPickup !== undefined ? { payAtPickup: d.payAtPickup } : {}),
      ...(d.tableDeposit !== undefined ? { tableDeposit: Math.round(d.tableDeposit) } : {}),
    };
    try {
      await db.businessSite.upsert({ where: { restaurantId: ctx.restaurantId }, create: { restaurantId: ctx.restaurantId, ...data }, update: data });
    } catch (error) {
      // Usi pal kisi aur ne wahi naam le liya
      if ((error as { code?: string }).code === "P2002") return jsonError("This name is already taken. Please choose another one.", 409);
      throw error;
    }
    await db.auditLog.create({
      data: { userId: ctx.userId, restaurantId: ctx.restaurantId, action: "SITE_SAVED", entity: "BusinessSite", entityId: ctx.restaurantId, details: { name: d.name, published: d.published } },
    });
    // Purana aur naya dono pata — naam badla ho toh purana band dikhe
    refreshSite(current?.name, d.name);
    return NextResponse.json({ success: true, data: { name: d.name, published: d.published } });
  } catch (error) {
    console.error("Save site error:", error);
    return jsonError("Something went wrong", 500);
  }
}
