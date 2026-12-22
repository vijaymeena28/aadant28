import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { jsonError, requireAuth } from "@/lib/api";
import { blobConfigured } from "@/lib/menu-images";
import { listOutlets } from "@/lib/outlets";
import { hotelPreview } from "@/lib/hotel/preview";
import { appOrigin } from "@/lib/hotel/requests";
import { ensureWebsiteQr, refreshSite, sitePath } from "@/lib/hotel/site";
import { ADVANCE_PERCENTS, CANCEL_POLICY_MAX, SITE_ABOUT_MAX, SITE_MAX_PHOTOS, SITE_TAGLINE_MAX, advancePercentOf, isMapUrl, isOwnSitePhoto, isSiteTheme, siteNameProblem, siteThemeKey, suggestSiteName } from "@/lib/hotel/site-rules";
import { getPaySettings, payOptions } from "@/lib/hotel/pay";
import { HOLD_MINUTES } from "@/lib/hotel/hold";

// "My Website" screen — hotel ki apni site ki jaankari. Abhi sirf preview wale hotels (lib/hotel/preview.ts).
const NOT_ON = "Your website is not available on this account yet.";

export async function GET(request: Request) {
  try {
    const auth = await requireAuth("settings");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    if (!(await hotelPreview(ctx.restaurantId))) return jsonError(NOT_ON, 404);

    const main = (await listOutlets(ctx.restaurantId))[0];
    const [site, hotel, photos, types] = await Promise.all([
      db.businessSite.findUnique({ where: { restaurantId: ctx.restaurantId } }),
      db.restaurant.findUnique({ where: { id: ctx.restaurantId }, select: { name: true } }),
      db.sitePhoto.findMany({ where: { restaurantId: ctx.restaurantId }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }], select: { id: true, url: true, caption: true, roomTypeId: true } }),
      main ? db.roomType.findMany({ where: { outletId: main.id, isActive: true }, orderBy: [{ sortOrder: "asc" }, { baseRate: "asc" }], select: { id: true, name: true } }) : [],
    ]);
    const name = site?.name ?? suggestSiteName(hotel?.name ?? "");
    return NextResponse.json({
      success: true,
      data: {
        saved: !!site,
        name,
        published: site?.published ?? false,
        tagline: site?.tagline ?? "",
        about: site?.about ?? "",
        mapUrl: site?.mapUrl ?? "",
        coverUrl: site?.coverUrl ?? null,
        theme: siteThemeKey(site?.theme),
        // "Pay karke book" — guest advance de toh booking turant pakki (lib/hotel/instant.ts)
        instantBooking: site?.instantBooking ?? false,
        advancePercent: advancePercentOf(site?.advancePercent),
        advancePercents: ADVANCE_PERCENTS,
        cancelPolicy: site?.cancelPolicy ?? "",
        cancelPolicyMax: CANCEL_POLICY_MAX,
        holdMinutes: HOLD_MINUTES,
        // Hotel ka apna Razorpay (Payments screen) juda hai ya nahi
        payReady: payOptions(await getPaySettings(ctx.restaurantId)).razorpay,
        photos,
        roomTypes: types,
        // Site ka pata — "<origin>/hotel/site/" + name
        linkBase: `${appOrigin(request)}${sitePath("")}`,
        maxPhotos: SITE_MAX_PHOTOS,
        restaurantId: ctx.restaurantId,
        photoStorageReady: blobConfigured(),
        mainProperty: main?.name ?? null,
        properties: (await listOutlets(ctx.restaurantId)).length,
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
  tagline: z.string().trim().max(SITE_TAGLINE_MAX, `Tagline can be at most ${SITE_TAGLINE_MAX} letters`),
  about: z.string().trim().max(SITE_ABOUT_MAX, `About can be at most ${SITE_ABOUT_MAX} letters`),
  mapUrl: z.string().trim().max(500),
  coverUrl: z.string().max(500).nullable(),
  // Site ka rang — purana khula page ye na bheje toh jo hai wahi rahe
  theme: z.string().max(20).optional(),
  instantBooking: z.boolean().optional(),
  advancePercent: z.number().optional(),
  cancelPolicy: z.string().trim().max(CANCEL_POLICY_MAX, `The cancellation note can be at most ${CANCEL_POLICY_MAX} letters`).optional(),
});

export async function PATCH(request: Request) {
  try {
    const auth = await requireAuth("settings");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    if (!(await hotelPreview(ctx.restaurantId))) return jsonError(NOT_ON, 404);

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
    // Publish — "Book now" ka booking QR (label "Website") taiyar
    const bookingQrId = d.published ? await ensureWebsiteQr(ctx.restaurantId, current?.bookingQrId ?? null) : current?.bookingQrId ?? null;

    const data = { name: d.name, published: d.published, tagline: d.tagline || null, about: d.about || null, mapUrl: d.mapUrl || null, coverUrl: d.coverUrl, bookingQrId, ...(isSiteTheme(d.theme) ? { theme: d.theme } : {}),
      ...(d.instantBooking !== undefined ? { instantBooking: d.instantBooking } : {}),
      ...(d.advancePercent !== undefined ? { advancePercent: advancePercentOf(d.advancePercent) } : {}),
      ...(d.cancelPolicy !== undefined ? { cancelPolicy: d.cancelPolicy || null } : {}),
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
