import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { jsonError, requireAuth } from "@/lib/api";
import { sitePreview } from "@/lib/site-preview";
import { deleteSitePhotoFiles, refreshSite } from "@/lib/my-site";
import { SITE_CAPTION_MAX, SITE_MAX_PHOTOS, isOwnSitePhoto } from "@/lib/my-site-rules";

// Website ki photos (gallery / cover). POST: upload ke baad jodo. PATCH: caption. DELETE: hatao.
async function guard() {
  const auth = await requireAuth("settings");
  if (auth.error) return { error: auth.error };
  if (!(await sitePreview(auth.ctx.restaurantId))) return { error: jsonError("Your website is not available on this account yet.", 404) };
  return { ctx: auth.ctx };
}

async function refresh(restaurantId: string) {
  const site = await db.businessSite.findUnique({ where: { restaurantId }, select: { name: true } });
  refreshSite(site?.name);
}

const addSchema = z.object({ url: z.string().max(500) });

export async function POST(request: Request) {
  try {
    const g = await guard();
    if (g.error) return g.error;
    const { ctx } = g;
    const parsed = addSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success || !isOwnSitePhoto(parsed.data.url, ctx.restaurantId)) return jsonError("Please upload the photo again", 400);

    const count = await db.sitePhoto.count({ where: { restaurantId: ctx.restaurantId } });
    if (count >= SITE_MAX_PHOTOS) {
      await deleteSitePhotoFiles([parsed.data.url], ctx.restaurantId);
      return jsonError(`You can add up to ${SITE_MAX_PHOTOS} photos. Remove one to add another.`, 400);
    }
    const photo = await db.sitePhoto.create({
      data: { restaurantId: ctx.restaurantId, url: parsed.data.url, sortOrder: count },
      select: { id: true, url: true, caption: true },
    });
    await refresh(ctx.restaurantId);
    return NextResponse.json({ success: true, data: photo });
  } catch (error) {
    console.error("Add site photo error:", error);
    return jsonError("Something went wrong", 500);
  }
}

const editSchema = z.object({ id: z.string().min(1).max(60), caption: z.string().trim().max(SITE_CAPTION_MAX) });

export async function PATCH(request: Request) {
  try {
    const g = await guard();
    if (g.error) return g.error;
    const { ctx } = g;
    const parsed = editSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError(parsed.error.issues[0]?.message || "Invalid details", 400);
    const { count } = await db.sitePhoto.updateMany({ where: { id: parsed.data.id, restaurantId: ctx.restaurantId }, data: { caption: parsed.data.caption || null } });
    if (!count) return jsonError("Photo not found", 404);
    await refresh(ctx.restaurantId);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Edit site photo error:", error);
    return jsonError("Something went wrong", 500);
  }
}

export async function DELETE(request: Request) {
  try {
    const g = await guard();
    if (g.error) return g.error;
    const { ctx } = g;
    const id = new URL(request.url).searchParams.get("id") || "";
    const photo = await db.sitePhoto.findFirst({ where: { id, restaurantId: ctx.restaurantId }, select: { id: true, url: true } });
    if (!photo) return jsonError("Photo not found", 404);
    await db.sitePhoto.delete({ where: { id: photo.id } });
    // Yahi photo cover bhi thi toh cover khaali
    await db.businessSite.updateMany({ where: { restaurantId: ctx.restaurantId, coverUrl: photo.url }, data: { coverUrl: null } });
    await deleteSitePhotoFiles([photo.url], ctx.restaurantId);
    await refresh(ctx.restaurantId);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Delete site photo error:", error);
    return jsonError("Something went wrong", 500);
  }
}
