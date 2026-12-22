import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { getPaymentSettings } from "@/lib/payments";
import { CheckoutError, onlineMode, startCheckout } from "@/lib/site-checkout";
import { jsonError } from "@/lib/api";
import { afterResponse } from "@/lib/after-response";
import { rateLimit, clientIp } from "@/lib/rate-limit";
import { notifyRestaurant } from "@/lib/push";
import { getPublicSite } from "@/lib/my-site";
import { BOOK_MAX_DAYS_AHEAD, BOOK_MAX_GUESTS, BOOK_NOTE_MAX, SITE_NAME_RE, WEBSITE_REQUEST, WEBSITE_SOURCE } from "@/lib/my-site-rules";

// Restaurant ki website ka "Book a table" form — bina login. Request Reservations screen ke "Website requests" mein
// aati hai (status REQUESTED); staff Confirm kare tabhi booking pakki. Spam rok: IP / phone / restaurant ki ginti.
const HOUR = 3600_000;
const DAY = 24 * HOUR;

const schema = z.object({
  name: z.string().trim().min(2, "Please enter your name").max(60),
  phone: z
    .string()
    .trim()
    .transform((v) => v.replace(/\D/g, "").slice(-10))
    .refine((v) => /^[6-9]\d{9}$/.test(v), "Please enter a valid 10-digit mobile number"),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Please choose a date"),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Please choose a time"),
  guests: z.number().int().min(1, "Please choose the number of guests").max(BOOK_MAX_GUESTS, `For more than ${BOOK_MAX_GUESTS} guests, please call the restaurant`),
  note: z.string().trim().max(BOOK_NOTE_MAX).optional(),
  // Insaan ko nahi dikhta — bot bhar deta hai
  company: z.string().max(200).optional(),
});

export async function POST(request: Request, { params }: { params: Promise<{ name: string }> }) {
  try {
    const { name } = await params;
    const site = SITE_NAME_RE.test(name) ? await getPublicSite(name) : null;
    if (!site || !site.tableBooking) return jsonError("Table booking is not open on this website", 404);

    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError(parsed.error.issues[0]?.message || "Please check the details", 400);
    const d = parsed.data;
    // Bot — "ho gaya" bol do, kuch save nahi
    if (d.company) return NextResponse.json({ success: true });

    const time = new Date(`${d.date}T${d.time}:00+05:30`);
    if (Number.isNaN(time.getTime())) return jsonError("Please choose a date and time", 400);
    if (time.getTime() < Date.now() + 30 * 60_000) return jsonError("Please choose a time at least 30 minutes from now", 400);
    if (time.getTime() > Date.now() + BOOK_MAX_DAYS_AHEAD * DAY) return jsonError(`Tables can be requested up to ${BOOK_MAX_DAYS_AHEAD} days ahead`, 400);

    const tooMany = "Too many requests. Please call the restaurant, or try again later.";
    if (!(await rateLimit(`sitebook:ip:${clientIp(request)}`, 6, HOUR))) return jsonError(tooMany, 429);
    if (!(await rateLimit(`sitebook:ph:${site.restaurantId}:${d.phone}`, 3, DAY))) return jsonError(tooMany, 429);
    if (!(await rateLimit(`sitebook:r:${site.restaurantId}`, 150, DAY))) return jsonError(tooMany, 429);

    // Isi number ki pehle se do request jawab ke intezaar mein
    const waiting = await db.reservation.count({ where: { outletId: site.outletId, status: WEBSITE_REQUEST, phone: d.phone, time: { gte: new Date() } } });
    if (waiting >= 2) return jsonError("You already have requests waiting. The restaurant will contact you soon.", 409);

    // Booking rakam (owner ne rakhi ho aur online payment chalu ho) — payment hote hi table pakki, request nahi
    const [row, settings] = await Promise.all([
      db.businessSite.findUnique({ where: { restaurantId: site.restaurantId }, select: { tableDeposit: true } }),
      getPaymentSettings(site.restaurantId),
    ]);
    const deposit = Number(row?.tableDeposit ?? 0);
    const online = onlineMode(settings);
    if (deposit > 0 && online) {
      const r = await db.restaurant.findUnique({ where: { id: site.restaurantId }, select: { name: true } });
      const started = await startCheckout({
        restaurantId: site.restaurantId,
        outletId: site.outletId,
        businessName: r?.name ?? "",
        kind: "TABLE",
        mode: online,
        amount: deposit,
        name: d.name,
        phone: d.phone,
        payload: { time: time.toISOString(), guests: d.guests, note: d.note || null },
      });
      return NextResponse.json({ success: true, data: { checkoutId: started.id, amount: deposit, razorpay: started.razorpay } });
    }

    await db.reservation.create({
      data: {
        restaurantId: site.restaurantId,
        outletId: site.outletId,
        type: "RESERVATION",
        status: WEBSITE_REQUEST,
        name: d.name,
        phone: d.phone,
        partySize: d.guests,
        time,
        note: d.note || null,
        createdBy: WEBSITE_SOURCE,
      },
    });

    const when = time.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
    afterResponse(() =>
      notifyRestaurant(
        site.restaurantId,
        { title: "New table request", body: `${d.name} · ${d.guests} guest${d.guests === 1 ? "" : "s"} · ${when}`, url: "/dashboard/reservations", tag: "site-table-request" },
        "reservations",
        site.outletId
      )
    );
    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof CheckoutError) return jsonError(error.message, 502);
    console.error("Site table request error:", error);
    return jsonError("Something went wrong. Please call the restaurant.", 500);
  }
}
