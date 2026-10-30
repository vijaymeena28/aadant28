import { db } from "@/lib/db";
import { jsonError, requireAuth } from "@/lib/api";

// Pre check-in mein guest ki bheji ID photo — sirf login wala front desk staff, sirf apni branch ki booking. ?doc=<id>
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAuth("frontdesk");
  if (auth.error) return auth.error;
  const { ctx } = auth;
  const { id } = await params;
  const url = new URL(request.url);
  const docId = url.searchParams.get("doc");

  const doc = await db.guestDocument.findFirst({
    where: { booking: { id, outletId: ctx.outletId }, ...(docId ? { id: docId } : {}) },
    orderBy: { createdAt: "asc" },
    select: { id: true, mimeType: true, data: true, booking: { select: { bookingNumber: true, guest: { select: { name: true, phone: true } } } } },
  });
  if (!doc?.booking) return jsonError("No ID photo (photos are deleted 30 days after check-out)", 404);

  // ?download=1 — PC mein save: RaviSharma_9876543210_BK-0012_ID2.jpg
  let disposition = "inline";
  if (url.searchParams.get("download") === "1") {
    const all = await db.guestDocument.findMany({ where: { bookingId: id }, select: { id: true }, orderBy: { createdAt: "asc" } });
    const n = all.length > 1 ? String(all.findIndex((x) => x.id === doc.id) + 1) : "";
    const ext = doc.mimeType === "image/png" ? "png" : doc.mimeType === "image/webp" ? "webp" : "jpg";
    const name = [doc.booking.guest.name.replace(/[^a-zA-Z0-9]+/g, ""), doc.booking.guest.phone, doc.booking.bookingNumber, `ID${n}`].filter(Boolean).join("_");
    disposition = `attachment; filename="${name}.${ext}"`;
  }

  return new Response(new Uint8Array(doc.data), {
    headers: { "Content-Type": doc.mimeType, "Cache-Control": "private, no-store", "Content-Disposition": disposition, "X-Content-Type-Options": "nosniff" },
  });
}
