import { NextResponse } from "next/server";
import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { requireAuth, jsonError } from "@/lib/api";
import { blobConfigured, menuImagePrefix } from "@/lib/menu-images";

// Dish photo upload — photo browser se SEEDHA Vercel Blob pe jaati hai (hamare server se nahi).
// Ye route sirf ek baar ka token deta hai: sirf menu wale staff, sirf apne restaurant ka folder, sirf chhoti photo.
export async function POST(request: Request) {
  try {
    const auth = await requireAuth("menu");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    if (!blobConfigured()) return jsonError("Photo storage is not set up yet (BLOB_READ_WRITE_TOKEN missing)", 503);

    const body = (await request.json()) as HandleUploadBody;
    const result = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async (pathname) => {
        if (!pathname.startsWith(menuImagePrefix(ctx.restaurantId))) throw new Error("Invalid upload path");
        return {
          allowedContentTypes: ["image/jpeg", "image/webp", "image/png"],
          // Browser 600x600 tak chhota karke bhejta hai (~50 KB) — 1 MB se badi photo nahi
          maximumSizeInBytes: 1024 * 1024,
          addRandomSuffix: true,
          // Photo kabhi badalti nahi (naya naam milta hai) — browser/CDN saal bhar cache kare
          cacheControlMaxAge: 60 * 60 * 24 * 365,
        };
      },
    });
    return NextResponse.json(result);
  } catch (error) {
    console.error("Menu photo upload error:", error);
    // Andar ka asli error (Blob / token) sirf log mein — user ko aam sandesh
    const known = error instanceof Error && error.message === "Invalid upload path";
    return jsonError(known ? "Invalid upload path" : "Upload failed. Please try again.", 400);
  }
}
