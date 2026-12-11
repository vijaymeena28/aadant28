import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { jsonError, requireAuth } from "@/lib/api";
import { decodeIdPhotos, idPhotosSchema } from "@/lib/hotel/guest-cards";
import { MAX_ID_PHOTOS, STAFF_ID_PHOTOS } from "@/lib/hotel/id-photos";
import { deleteIdPhotoBlobs, readIdPhoto, storeIdPhotos } from "@/lib/hotel/id-photo-store";

const addSchema = z.object({
  idPhotos: idPhotosSchema.min(1, "Please add a photo").max(STAFF_ID_PHOTOS, `You can add up to ${STAFF_ID_PHOTOS} ID photos at a time`),
});

// Front desk — booking ke baad guest ki ID photo jodo (aage ki booking ka guest aaya, ya pehle photo reh gayi). Sab main guest (0) ki.
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireAuth("frontdesk");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const { id } = await params;

    const b = await db.booking.findFirst({ where: { id, outletId: ctx.outletId }, select: { id: true, status: true, _count: { select: { idDocuments: true } } } });
    if (!b) return jsonError("Booking not found", 404);
    if (b.status === "CANCELLED" || b.status === "NO_SHOW") return jsonError("This booking is closed", 400);

    const parsed = addSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError(parsed.error.issues[0]?.message || "Please check the photos", 400);
    if (b._count.idDocuments + parsed.data.idPhotos.length > MAX_ID_PHOTOS) return jsonError(`A booking can have up to ${MAX_ID_PHOTOS} ID photos`, 400);
    const decoded = decodeIdPhotos(parsed.data.idPhotos.map((p) => ({ data: p.data, guest: 0 })));
    if ("error" in decoded) return jsonError(decoded.error!, 400);

    // Blob mein taale ke saath (database mein sirf pata)
    const stored = await storeIdPhotos(decoded.docs);
    await db.guestDocument.createMany({ data: stored.map((d) => ({ ...d, bookingId: b.id })) }).catch(async (err) => {
      await deleteIdPhotoBlobs(stored.map((x) => x.blobUrl));
      throw err;
    });
    return NextResponse.json({ success: true, data: { message: decoded.docs.length > 1 ? "ID photos saved" : "ID photo saved" } });
  } catch (error) {
    console.error("Add ID photo error:", error);
    return jsonError("Something went wrong. Please try again.", 500);
  }
}

// Galat photo hatao — sirf is booking ki (QR request wali nahi). ?doc=<id>
export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireAuth("frontdesk");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const { id } = await params;
    const docId = new URL(request.url).searchParams.get("doc");
    if (!docId) return jsonError("Photo not found", 404);

    const where = { id: docId, booking: { id, outletId: ctx.outletId } };
    const doc = await db.guestDocument.findFirst({ where, select: { blobUrl: true } });
    const { count } = await db.guestDocument.deleteMany({ where });
    if (!count) return jsonError("Photo not found", 404);
    await deleteIdPhotoBlobs([doc?.blobUrl]);
    return NextResponse.json({ success: true, data: { message: "ID photo removed" } });
  } catch (error) {
    console.error("Remove ID photo error:", error);
    return jsonError("Something went wrong. Please try again.", 500);
  }
}

// Booking ki ID photo (guest ne pre check-in mein bheji ya front desk ne li) — sirf login wala front desk staff, sirf apni branch ki booking. ?doc=<id>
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
    select: { id: true, mimeType: true, data: true, blobUrl: true, booking: { select: { bookingNumber: true, guest: { select: { name: true, phone: true } } } } },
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

  // Blob wali photo ka taala yahin (server pe) khulta hai
  let photo: Uint8Array;
  try {
    photo = await readIdPhoto(doc);
  } catch (error) {
    console.error("Open ID photo error:", error);
    return jsonError("Could not open this ID photo. Please try again.", 500);
  }
  return new Response(new Uint8Array(photo), {
    headers: { "Content-Type": doc.mimeType, "Cache-Control": "private, no-store", "Content-Disposition": disposition, "X-Content-Type-Options": "nosniff" },
  });
}
