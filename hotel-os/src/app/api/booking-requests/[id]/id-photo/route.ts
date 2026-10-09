import { db } from "@/lib/db";
import { jsonError, requireAuth } from "@/lib/api";

// Guest ka ID photo — sirf login wala front desk staff, sirf apne hotel ka. Browser/CDN cache nahi karta.
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAuth("frontdesk");
  if (auth.error) return auth.error;
  const { ctx } = auth;
  const { id } = await params;

  const doc = await db.guestDocument.findFirst({
    where: { request: { id, restaurantId: ctx.restaurantId } },
    select: { mimeType: true, data: true, request: { select: { guestName: true, guestPhone: true, bookingId: true } } },
  });
  if (!doc) return jsonError("No ID photo (photos are deleted 30 days after check-out)", 404);

  // ?download=1 — PC mein save: RaviSharma_9876543210_BK-0012_ID.jpg
  let disposition = "inline";
  if (new URL(request.url).searchParams.get("download") === "1") {
    const booking = doc.request.bookingId
      ? await db.booking.findUnique({ where: { id: doc.request.bookingId }, select: { bookingNumber: true } })
      : null;
    const ext = doc.mimeType === "image/png" ? "png" : doc.mimeType === "image/webp" ? "webp" : "jpg";
    const name = [doc.request.guestName.replace(/[^a-zA-Z0-9]+/g, ""), doc.request.guestPhone, booking?.bookingNumber, "ID"].filter(Boolean).join("_");
    disposition = `attachment; filename="${name}.${ext}"`;
  }

  return new Response(new Uint8Array(doc.data), {
    headers: {
      "Content-Type": doc.mimeType,
      "Cache-Control": "private, no-store",
      "Content-Disposition": disposition,
      "X-Content-Type-Options": "nosniff",
    },
  });
}
