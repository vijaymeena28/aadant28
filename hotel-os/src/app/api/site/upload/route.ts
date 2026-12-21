import { NextResponse } from "next/server";
import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { requireAuth, jsonError } from "@/lib/api";
import { blobConfigured } from "@/lib/menu-images";
import { hotelPreview } from "@/lib/hotel/preview";
import { sitePhotoPrefix } from "@/lib/hotel/site-rules";

// Website ki photo — browser se SEEDHA Vercel Blob pe (dish photo jaisa hi). Ye route sirf ek baar ka token deta hai:
// sirf owner / manager, sirf apne hotel ka folder, sirf chhoti ki hui photo.
export async function POST(request: Request) {
  try {
    const auth = await requireAuth("settings");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    if (!(await hotelPreview(ctx.restaurantId))) return jsonError("Your website is not available on this account yet.", 404);
    if (!blobConfigured()) return jsonError("Photo storage is not set up yet (BLOB_READ_WRITE_TOKEN missing)", 503);

    const body = (await request.json()) as HandleUploadBody;
    const result = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async (pathname) => {
        if (!pathname.startsWith(sitePhotoPrefix(ctx.restaurantId))) throw new Error("Invalid upload path");
        return {
          allowedContentTypes: ["image/jpeg", "image/webp", "image/png"],
          // Browser lamba kinara 1600 tak chhota karke bhejta hai (~200-400 KB) — 2 MB se badi photo nahi
          maximumSizeInBytes: 2 * 1024 * 1024,
          addRandomSuffix: true,
          cacheControlMaxAge: 60 * 60 * 24 * 365,
        };
      },
    });
    return NextResponse.json(result);
  } catch (error) {
    console.error("Site photo upload error:", error);
    const known = error instanceof Error && error.message === "Invalid upload path";
    return jsonError(known ? "Invalid upload path" : "Upload failed. Please try again.", 400);
  }
}
