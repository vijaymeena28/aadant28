import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { jsonError } from "@/lib/api";
import { rateLimit, clientIp } from "@/lib/rate-limit";
import { restaurantHasAccess } from "@/lib/subscription";
import { ID_TYPES, addDays, cleanPhone, dateKey, nightsBetween, parseDateKey, today } from "@/lib/hotel";
import { freeRooms, newToken, quote, resolveEntry } from "@/lib/hotel/requests";
import { nightlyRates } from "@/lib/hotel/rates";
import { readTax } from "@/lib/hotel/tax";
import { notifyHotel } from "@/lib/push";
import { checkGuestCards, decodeIdPhotos, idPhotosSchema } from "@/lib/hotel/guest-cards";
import { deleteIdPhotoBlobs, storeIdPhotos } from "@/lib/hotel/id-photo-store";
import { otherGuestSchema } from "@/lib/hotel/other-guests";
import { MEAL_LABEL, MEAL_PLANS, planRate, plansOf } from "@/lib/hotel/meal-plans";
import { instantSetup, startInstant } from "@/lib/hotel/instant";
import { HOLD_MINUTES } from "@/lib/hotel/hold";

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

    const [types, free, instant] = await Promise.all([
      db.roomType.findMany({ where: { outletId: outlet.id, isActive: true }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] }),
      dateError ? Promise.resolve([]) : freeRooms(outlet.id, checkIn, checkOut),
      // Website ka "Book now": advance dete hi booking pakki (owner ne chalu kiya ho) — lib/hotel/instant.ts
      entry.room ? null : instantSetup(outlet.restaurantId, entry.qrId),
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
          // Guest ke page pe andaaza (meal plan badalne pe) — server jaisa hisaab
          tax: readTax(h),
        },
        // Room ka QR — ye room pehle se chuna; guest ruka ho toh booking nahi (room service)
        room: entry.room ? { id: entry.room.id, number: entry.room.number, roomTypeId: entry.room.roomTypeId, occupied: entry.room.occupied } : null,
        today: dateKey(today()),
        checkIn: dateKey(checkIn),
        checkOut: dateKey(checkOut),
        dateError,
        instant: instant ? { percent: instant.percent, policy: instant.policy, holdMinutes: HOLD_MINUTES } : null,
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
            quote: dateError ? null : quote(nightsRates, readTax(h)),
            // Meal plans — har guest har raat ka extra (EP hamesha)
            mealPlans: plansOf(t).map((p) => ({ plan: p, rate: planRate(t, p) ?? 0 })),
          };
        }),
      },
    });
  } catch (error) {
    console.error("Public booking info error:", error);
    return jsonError("Something went wrong", 500);
  }
}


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
  idType: z.enum(ID_TYPES, { message: "Please choose your ID type" }),
  idNumber: z.string().trim().min(4, "Please enter your ID number").max(40),
  notes: z.string().trim().max(300).optional(),
  mealPlan: z.enum(MEAL_PLANS).default("EP"),
  // Guest 2, 3, 4… — har guest ka card (adults pehle, phir bachhe). Adult: naam + ID; bachha: naam
  otherGuests: z.array(otherGuestSchema).max(39).default([]),
  idPhotos: idPhotosSchema.min(1, "Please upload a photo of your ID"),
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

    // Har guest ka card aur har adult ki ID photo
    const cardError = checkGuestCards(d.adults, d.children, d.otherGuests, d.idPhotos);
    if (cardError) return jsonError(cardError, 400);
    const decoded = decodeIdPhotos(d.idPhotos);
    if ("error" in decoded) return jsonError(decoded.error!, 400);
    const docs = decoded.docs;

    // Har request ke saath ID photos (MB mein) database mein jaati hain — ek hotel pe din mein 100 se zyada QR request nahi.
    // Warna koi IP aur number badal badal ke nakli request bhej ke saare apps ka database bhar deta.
    if (!(await rateLimit(`hotel-req:outlet:${outlet.id}`, 100, 24 * 60 * 60_000))) {
      return jsonError("We are getting too many requests right now. Please call the reception to book.", 429);
    }

    const type = await db.roomType.findFirst({ where: { id: d.roomTypeId, outletId: outlet.id, isActive: true } });
    if (!type) return jsonError("This room type is not available", 400);
    // Room ki limit se zyada log — request jaane do, hotel accept karte waqt extra bed / bada room tay karega

    const free = (await freeRooms(outlet.id, checkIn, checkOut)).filter((r) => r.roomTypeId === type.id);
    if (!free.length) return jsonError(`No ${type.name} room is free on these dates. Please choose other dates or another room type.`, 409);
    if (d.roomId && !free.some((r) => r.id === d.roomId)) return jsonError("The room you chose is no longer free. Please choose another.", 409);

    // Meal plan — room type pe na mile toh mana
    const mealRate = planRate(type, d.mealPlan);
    if (mealRate == null) return jsonError(`${type.name} does not offer ${MEAL_LABEL[d.mealPlan]}. Please choose another meal plan.`, 400);
    const rates = (await nightlyRates(db, type.id, checkIn, checkOut)).map((x) => x.rate);
    const est = quote(rates, readTax(outlet.restaurant), mealRate * (d.adults + d.children) * Math.max(1, rates.length));
    // ID photo Blob mein taale ke saath (database mein sirf pata) — save fail ho toh Blob wali bhi hatao
    const stored = await storeIdPhotos(docs);
    const req = await db.bookingRequest
      .create({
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
          mealPlan: d.mealPlan,
          otherGuests: d.otherGuests.length ? d.otherGuests : undefined,
          notes: d.notes || null,
          qrLabel: entry.label,
          estimate: est.total,
          idDocuments: { create: stored },
        },
        select: { token: true, id: true, restaurantId: true, outletId: true, roomTypeId: true, roomId: true, checkIn: true, checkOut: true, guestName: true },
      })
      .catch(async (err) => {
        await deleteIdPhotoBlobs(stored.map((x) => x.blobUrl));
        throw err;
      });

    // Website se "pay karke book": room 15 minute rok lo aur payment shuru — booking paisa aate hi (staff ke Accept ke bina).
    // Hold na ho paaye (bahut request ek saath / Razorpay band) toh ye request purane tareeke se hotel ke paas jaati hai.
    const instant = await instantSetup(outlet.restaurantId, entry.qrId);
    let notice: string | undefined;
    if (instant) {
      const started = await startInstant({ ...req, estimate: est.total }, instant);
      if (started.ok) return NextResponse.json({ success: true, data: { token: req.token, pay: true } });
      if (started.reason === "NO_ROOM") {
        await db.bookingRequest.delete({ where: { id: req.id } }).catch(() => {});
        await deleteIdPhotoBlobs(stored.map((x) => x.blobUrl));
        return jsonError(`No ${type.name} room is free on these dates any more. Please choose other dates or another room type.`, 409);
      }
      notice = "Online payment is not available right now. Your request has been sent to the hotel and they will confirm it.";
    }
    // Front desk ke phone pe — app band ho tab bhi
    await notifyHotel(
      outlet.restaurantId,
      { title: "New booking request", body: `${d.name} · ${type.name} · ${d.checkIn} → ${d.checkOut} (${entry.label})`, url: "/hotel/dashboard/bookings?tab=requests", tag: "booking-request" },
      "frontdesk",
      outlet.id
    ).catch(() => {});

    return NextResponse.json({ success: true, data: { token: req.token, notice } });
  } catch (error) {
    console.error("Public booking request error:", error);
    return jsonError("Something went wrong. Please try again.", 500);
  }
}
