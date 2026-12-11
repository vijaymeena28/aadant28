import { db } from "@/lib/db";
import { jsonError, requireAuth } from "@/lib/api";
import { readIdPhoto } from "@/lib/hotel/id-photo-store";

// Guest ka ID photo — sirf login wala front desk staff, sirf apne hotel ka. Browser/CDN cache nahi karta.
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAuth("frontdesk");
  if (auth.error) return auth.error;
  const { ctx } = auth;
  const { id } = await params;

  // Kai photos — ?doc=<id>; na ho toh pehli
  const url = new URL(request.url);
  const docId = url.searchParams.get("doc");
  const doc = await db.guestDocument.findFirst({
    where: { request: { id, restaurantId: ctx.restaurantId }, ...(docId ? { id: docId } : {}) },
    orderBy: { createdAt: "asc" },
    select: { id: true, mimeType: true, data: true, blobUrl: true, request: { select: { guestName: true, guestPhone: true, bookingId: true } } },
  });
  if (!doc?.request) return jsonError("No ID photo (photos are deleted 30 days after check-out)", 404);
  const req = doc.request;

  // ?download=1 — PC mein save: RaviSharma_9876543210_BK-0012_ID.jpg
  let disposition = "inline";
  if (url.searchParams.get("download") === "1") {
    const booking = req.bookingId
      ? await db.booking.findUnique({ where: { id: req.bookingId }, select: { bookingNumber: true } })
      : null;
    const ext = doc.mimeType === "image/png" ? "png" : doc.mimeType === "image/webp" ? "webp" : "jpg";
    // Kai photos — har file ka naam alag: ..._ID1.jpg, ..._ID2.jpg
    const all = await db.guestDocument.findMany({ where: { requestId: id }, select: { id: true }, orderBy: { createdAt: "asc" } });
    const n = all.length > 1 ? String(all.findIndex((x) => x.id === doc.id) + 1) : "";
    const name = [req.guestName.replace(/[^a-zA-Z0-9]+/g, ""), req.guestPhone, booking?.bookingNumber, `ID${n}`].filter(Boolean).join("_");
    disposition = `attachment; filename="${name}.${ext}"`;
  }

  // Blob wali photo ka taala yahin (server pe) khulta hai
  let photo: Uint8Array;
  try {
    photo = await readIdPhoto(doc);
  } catch (error) {
    console.error("Open ID photo error:", error);
    return jsonError("Could not open this ID photo. Please try again.", 500);
  }
  return new Response(new Uint8Array(photo), {
    headers: {
      "Content-Type": doc.mimeType,
      "Cache-Control": "private, no-store",
      "Content-Disposition": disposition,
      "X-Content-Type-Options": "nosniff",
    },
  });
}
