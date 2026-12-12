import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { jsonError } from "@/lib/api";
import { rateLimit, clientIp } from "@/lib/rate-limit";
import { ID_TYPES, dateKey } from "@/lib/hotel";
import { notifyHotel } from "@/lib/push";
import { otherGuestSchema } from "@/lib/hotel/other-guests";
import { checkGuestCards, decodeIdPhotos, idPhotosSchema } from "@/lib/hotel/guest-cards";
import { deleteIdPhotoBlobs, storeIdPhotos } from "@/lib/hotel/id-photo-store";

// Pre check-in — booking confirm hone pe guest ko link (booking.publicToken). Aane se pehle ID, saath ke guests
// aur aane ka samay bhar de; reception pe sirf chaabi. Sirf RESERVED booking pe.
type Params = { params: Promise<{ token: string }> };
const TOKEN = /^[A-Za-z0-9_-]{16,40}$/;

async function load(token: string) {
  if (!TOKEN.test(token)) return null;
  return db.booking.findUnique({
    where: { publicToken: token, outlet: { restaurant: { isActive: true } } },
    select: {
      id: true,
      restaurantId: true,
      outletId: true,
      bookingNumber: true,
      status: true,
      checkIn: true,
      checkOut: true,
      adults: true,
      children: true,
      arrivalTime: true,
      preCheckinAt: true,
      guest: { select: { id: true, name: true, idType: true, idNumber: true } },
      roomType: { select: { name: true } },
      outlet: { select: { restaurant: { select: { name: true, logo: true, checkInTime: true } } } },
      _count: { select: { idDocuments: true } },
    },
  });
}

export async function GET(_request: Request, { params }: Params) {
  const b = await load((await params).token);
  if (!b) return jsonError("This link is not valid", 404);
  const h = b.outlet.restaurant;
  // ID ki jaankari sirf aane se pehle (RESERVED). Yahi token bill link mein bhi hota hai — check-in ke baad
  // bill jisko bhi bheja gaya ho, wo is page se ID ke ank ya saath ke guests ke naam na dekh sake.
  const open = b.status === "RESERVED";
  return NextResponse.json({
    success: true,
    data: {
      hotel: { name: h.name, logo: h.logo, checkInTime: h.checkInTime },
      bookingNumber: b.bookingNumber,
      status: b.status,
      checkIn: dateKey(b.checkIn),
      checkOut: dateKey(b.checkOut),
      roomType: b.roomType.name,
      adults: b.adults,
      children: b.children,
      guestName: b.guest.name,
      // Pehle bhara hua (dobara khola) — ID number ke aakhri 4 ank hi
      done: !!b.preCheckinAt,
      arrivalTime: open ? b.arrivalTime : null,
      idType: open ? b.guest.idType : null,
      idLast4: open && b.guest.idNumber ? b.guest.idNumber.slice(-4) : null,
      photos: open ? b._count.idDocuments : 0,
    },
  });
}

const schema = z.object({
  idType: z.enum(ID_TYPES, { message: "Please choose your ID type" }),
  idNumber: z.string().trim().min(4, "Please enter your ID number").max(40),
  otherGuests: z.array(otherGuestSchema).max(39).default([]),
  idPhotos: idPhotosSchema.min(1, "Please upload a photo of your ID"),
  // "15:30" — kab tak pahunchenge
  arrivalTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional().or(z.literal("")),
});

export async function POST(request: Request, { params }: Params) {
  try {
    if (!(await rateLimit(`hotel-checkin:ip:${clientIp(request)}`, 10, 60 * 60_000))) return jsonError("Too many tries. Please try again later.", 429);
    const b = await load((await params).token);
    if (!b) return jsonError("This link is not valid", 404);
    if (b.status !== "RESERVED") return jsonError(b.status === "CHECKED_IN" ? "You are already checked in. Enjoy your stay!" : "This booking is not active. Please contact the hotel.", 400);

    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError(parsed.error.issues[0]?.message || "Please check your details", 400);
    const d = parsed.data;
    const cardError = checkGuestCards(b.adults, b.children, d.otherGuests, d.idPhotos);
    if (cardError) return jsonError(cardError, 400);
    const decoded = decodeIdPhotos(d.idPhotos);
    if ("error" in decoded) return jsonError(decoded.error!, 400);

    // ID photo Blob mein taale ke saath (database mein sirf pata)
    const stored = await storeIdPhotos(decoded.docs);
    // Dobara bhara — purani photos hatengi; unki Blob wali file bhi (save hone ke baad)
    const oldPhotos = b.preCheckinAt ? await db.guestDocument.findMany({ where: { bookingId: b.id }, select: { blobUrl: true } }) : [];
    await db
      .$transaction([
        db.guest.update({ where: { id: b.guest.id }, data: { idType: d.idType, idNumber: d.idNumber } }),
        // Dobara bhara — purani photos hata ke nayi. Pehli baar — front desk ki li hui photo rehne do
        ...(b.preCheckinAt ? [db.guestDocument.deleteMany({ where: { bookingId: b.id } })] : []),
        db.booking.update({
          where: { id: b.id },
          data: {
            otherGuests: d.otherGuests.length ? d.otherGuests : undefined,
            arrivalTime: d.arrivalTime || null,
            preCheckinAt: new Date(),
            idDocuments: { create: stored },
          },
        }),
      ])
      .catch(async (err) => {
        await deleteIdPhotoBlobs(stored.map((x) => x.blobUrl));
        throw err;
      });
    await deleteIdPhotoBlobs(oldPhotos.map((x) => x.blobUrl));

    // Front desk ko — guest aane wala hai, details taiyaar
    await notifyHotel(
      b.restaurantId,
      { title: `Pre check-in done — ${b.guest.name}`, body: `${b.bookingNumber} · ${dateKey(b.checkIn)}${d.arrivalTime ? ` · arriving ~${d.arrivalTime}` : ""}`, url: `/hotel/dashboard/bookings/${b.id}`, tag: `precheckin-${b.id}` },
      "frontdesk",
      b.outletId
    ).catch(() => {});
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Pre check-in error:", error);
    return jsonError("Something went wrong. Please try again.", 500);
  }
}
