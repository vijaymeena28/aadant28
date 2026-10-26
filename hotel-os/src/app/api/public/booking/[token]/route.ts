import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { jsonError } from "@/lib/api";
import { rateLimit, clientIp } from "@/lib/rate-limit";
import { restaurantHasAccess } from "@/lib/subscription";
import { ID_TYPES, addDays, cleanPhone, dateKey, nightsBetween, parseDateKey, today } from "@/lib/hotel";
import { freeRooms, newToken, quote, resolveEntry } from "@/lib/hotel/requests";
import { nightlyRates } from "@/lib/hotel/rates";
import { notifyHotel } from "@/lib/push";
import { MAX_ID_PHOTOS } from "@/lib/hotel/id-photos";
import { otherGuestSchema } from "@/lib/hotel/other-guests";

// Booking QR / room ka QR (bina login) — GET: hotel + room types + in dates pe khaali rooms; POST: booking request
type Params = { params: Promise<{ token: string }> };

const MAX_NIGHTS = 30;
const MAX_AHEAD_DAYS = 365;

function checkDates(checkIn: Date | null, checkOut: Date | null) {
  if (!checkIn || !checkOut) return "Please choose check-in and check-out dates";
  if (checkIn < today()) return "Check-in date cannot be in the past";
  if (checkIn > addDays(today(), MAX_AHEAD_DAYS)) return "Bookings open up to one year ahead";
  if (checkOut <= checkIn) return "Check-out must be after check-in";
  if (nightsBetween(checkIn, checkOut) > MAX_NIGHTS) return `Online requests can be for at most ${MAX_NIGHTS} nights`;
  return null;
}

export async function GET(request: Request, { params }: Params) {
  try {
    const { token } = await params;
    const entry = await resolveEntry(token);
    if (!entry || !(await restaurantHasAccess(entry.outlet.restaurantId))) {
      return jsonError("This QR is not active. Please ask the reception.", 404);
    }
    const { outlet } = entry;
    const h = outlet.restaurant;

    const url = new URL(request.url);
    const checkIn = parseDateKey(url.searchParams.get("checkIn")) ?? today();
    const checkOut = parseDateKey(url.searchParams.get("checkOut")) ?? addDays(checkIn, 1);
    const dateError = checkDates(checkIn, checkOut);

    const [types, free] = await Promise.all([
      db.roomType.findMany({ where: { outletId: outlet.id, isActive: true }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] }),
      dateError ? Promise.resolve([]) : freeRooms(outlet.id, checkIn, checkOut),
    ]);
    // Har type ka raat-raat rate (normal / weekend / tyohar)
    const calendars = new Map<string, number[]>();
    if (!dateError) for (const t of types) calendars.set(t.id, (await nightlyRates(db, t.id, checkIn, checkOut)).map((x) => x.rate));

    return NextResponse.json({
      success: true,
      data: {
        hotel: {
          name: h.name,
          property: outlet.name,
          logo: h.logo,
          address: [outlet.address || h.address, outlet.city || h.city].filter(Boolean).join(", "),
          phone: outlet.phone || h.phone,
          checkInTime: h.checkInTime,
          checkOutTime: h.checkOutTime,
          gst: h.roomGstEnabled,
        },
        // Room ka QR — ye room pehle se chuna; guest ruka ho toh booking nahi (room service)
        room: entry.room ? { id: entry.room.id, number: entry.room.number, roomTypeId: entry.room.roomTypeId, occupied: entry.room.occupied } : null,
        today: dateKey(today()),
        checkIn: dateKey(checkIn),
        checkOut: dateKey(checkOut),
        dateError,
        roomTypes: types.map((t) => {
          const nightsRates = calendars.get(t.id) ?? [];
          // Dikhane ke liye — in dates ka ek raat ka average
          const rate = nightsRates.length ? Math.round((nightsRates.reduce((s, x) => s + x, 0) / nightsRates.length) * 100) / 100 : Number(t.baseRate);
          return {
            id: t.id,
            name: t.name,
            description: t.description,
            amenities: t.amenities,
            maxAdults: t.maxAdults,
            maxChildren: t.maxChildren,
            rate,
            freeRooms: free.filter((r) => r.roomTypeId === t.id).map((r) => ({ id: r.id, number: r.number, floor: r.floor })),
            quote: dateError ? null : quote(nightsRates, h.roomGstEnabled),
          };
        }),
      },
    });
  } catch (error) {
    console.error("Public booking info error:", error);
    return jsonError("Something went wrong", 500);
  }
}

const MAX_PHOTO_BYTES = 1.5 * 1024 * 1024;

const schema = z.object({
  checkIn: z.string(),
  checkOut: z.string(),
  adults: z.coerce.number().int().min(1, "At least 1 adult").max(20),
  children: z.coerce.number().int().min(0).max(20).default(0),
  roomTypeId: z.string().min(1, "Please choose a room type"),
  roomId: z.string().optional().nullable(),
  name: z.string().trim().min(2, "Please enter your name").max(80),
  phone: z.string().max(20),
  email: z.string().trim().email("Please enter a valid email").max(200).optional().or(z.literal("")),
  address: z.string().trim().max(300).optional(),
  idType: z.enum(ID_TYPES, { errorMap: () => ({ message: "Please choose your ID type" }) }),
  idNumber: z.string().trim().min(4, "Please enter your ID number").max(40),
  notes: z.string().trim().max(300).optional(),
  // Guest 2, 3, 4… — har guest ka card (adults pehle, phir bachhe). Adult: naam + ID; bachha: naam
  otherGuests: z.array(otherGuestSchema).max(39).default([]),
  // Browser chhota karke bhejta hai — data:image/jpeg;base64,... guest: 0 = main guest, 1.. = otherGuests[n-1]
  idPhotos: z
    .array(z.object({ data: z.string().min(1), guest: z.number().int().min(0).max(MAX_ID_PHOTOS) }))
    .min(1, "Please upload a photo of your ID")
    .max(MAX_ID_PHOTOS, `You can add up to ${MAX_ID_PHOTOS} ID photos`),
});

export async function POST(request: Request, { params }: Params) {
  try {
    const { token } = await params;
    if (!(await rateLimit(`hotel-req:ip:${clientIp(request)}`, 10, 60 * 60_000))) {
      return jsonError("Too many requests from this network. Please try again later or ask the reception.", 429);
    }

    const entry = await resolveEntry(token);
    if (!entry || !(await restaurantHasAccess(entry.outlet.restaurantId))) {
      return jsonError("This QR is not active. Please ask the reception.", 404);
    }
    const { outlet } = entry;
    // "May I help you?" room QR booking ke liye nahi
    if (entry.room) return jsonError("Please use the booking QR at the reception to book a room.", 400);
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError(parsed.error.issues[0]?.message || "Please check your details", 400);
    const d = parsed.data;

    const phone = cleanPhone(d.phone);
    if (!phone) return jsonError("Please enter a valid 10-digit mobile number", 400);
    if (!(await rateLimit(`hotel-req:phone:${phone}`, 5, 24 * 60 * 60_000))) {
      return jsonError("You have sent many requests today. Please contact the reception.", 429);
    }

    const checkIn = parseDateKey(d.checkIn);
    const checkOut = parseDateKey(d.checkOut);
    const dateError = checkDates(checkIn, checkOut);
    if (dateError || !checkIn || !checkOut) return jsonError(dateError ?? "Please choose your dates", 400);

    // Har guest ka card — adults - 1 adult cards + saare bachhe
    const otherAdults = d.otherGuests.filter((g) => !g.child).length;
    if (otherAdults !== d.adults - 1 || d.otherGuests.length - otherAdults !== d.children) {
      return jsonError("Please fill the details of every guest", 400);
    }
    if (d.idPhotos.some((p) => p.guest > d.otherGuests.length)) return jsonError("Please check the ID photos of your guests", 400);
    // Har adult ki kam se kam ek ID photo (0 = Guest 1)
    const needPhoto = [0, ...d.otherGuests.flatMap((g, i) => (g.child ? [] : [i + 1]))];
    const missing = needPhoto.find((n) => !d.idPhotos.some((p) => p.guest === n));
    if (missing !== undefined) return jsonError(`Please add the ID photo of guest ${missing + 1}`, 400);

    const docs: { mimeType: string; data: Buffer; guestIndex: number }[] = [];
    for (const p of d.idPhotos) {
      const photo = p.data.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
      if (!photo) return jsonError("ID photo must be a JPG, PNG or WebP image", 400);
      const data = Buffer.from(photo[2], "base64");
      if (data.length > MAX_PHOTO_BYTES) return jsonError("An ID photo is too large. Please take a smaller photo.", 400);
      docs.push({ mimeType: photo[1], data, guestIndex: p.guest });
    }

    const type = await db.roomType.findFirst({ where: { id: d.roomTypeId, outletId: outlet.id, isActive: true } });
    if (!type) return jsonError("This room type is not available", 400);
    // Room ki limit se zyada log — request jaane do, hotel accept karte waqt extra bed / bada room tay karega

    const free = (await freeRooms(outlet.id, checkIn, checkOut)).filter((r) => r.roomTypeId === type.id);
    if (!free.length) return jsonError(`No ${type.name} room is free on these dates. Please choose other dates or another room type.`, 409);
    if (d.roomId && !free.some((r) => r.id === d.roomId)) return jsonError("The room you chose is no longer free. Please choose another.", 409);

    const est = quote((await nightlyRates(db, type.id, checkIn, checkOut)).map((x) => x.rate), outlet.restaurant.roomGstEnabled);
    const req = await db.bookingRequest.create({
      data: {
        token: newToken(16),
        restaurantId: outlet.restaurantId,
        outletId: outlet.id,
        roomTypeId: type.id,
        roomId: d.roomId || null,
        checkIn,
        checkOut,
        adults: d.adults,
        children: d.children,
        guestName: d.name,
        guestPhone: phone,
        guestEmail: d.email || null,
        guestAddress: d.address || null,
        idType: d.idType,
        idNumber: d.idNumber,
        otherGuests: d.otherGuests.length ? d.otherGuests : undefined,
        notes: d.notes || null,
        qrLabel: entry.label,
        estimate: est.total,
        idDocuments: { create: docs },
      },
      select: { token: true },
    });
    // Front desk ke phone pe — app band ho tab bhi
    await notifyHotel(
      outlet.restaurantId,
      { title: "New booking request", body: `${d.name} · ${type.name} · ${d.checkIn} → ${d.checkOut} (${entry.label})`, url: "/hotel/dashboard/bookings?tab=requests", tag: "booking-request" },
      "frontdesk",
      outlet.id
    ).catch(() => {});

    return NextResponse.json({ success: true, data: { token: req.token } });
  } catch (error) {
    console.error("Public booking request error:", error);
    return jsonError("Something went wrong. Please try again.", 500);
  }
}
