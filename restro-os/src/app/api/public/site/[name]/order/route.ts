import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { jsonError } from "@/lib/api";
import { rateLimit, clientIp } from "@/lib/rate-limit";
import { getPublicSite } from "@/lib/my-site";
import { SITE_NAME_RE, TAKEAWAY_NOTE_MAX, TAKEAWAY_PICKUP } from "@/lib/my-site-rules";
import { OrderError, orderItemsSchema, priceItems } from "@/lib/create-order";
import { getPaymentSettings } from "@/lib/payments";
import { CheckoutError, onlineMode, startCheckout } from "@/lib/site-checkout";

// Restaurant ki website se parcel (takeaway) order. Bina login.
// ONLINE = restaurant ke apne Razorpay se payment, payment hote hi order kitchen mein. PICKUP = lene aane par paisa
// (sirf jab owner ne ye switch on kiya ho). Daam hamesha database se. Order tab banta hai jab paisa pakka ho.
const schema = z.object({
  name: z.string().trim().min(2, "Please enter your name").max(60),
  phone: z
    .string()
    .trim()
    .transform((v) => v.replace(/[\s-]/g, "").replace(/^(\+91|0)/, ""))
    .pipe(z.string().regex(/^[6-9]\d{9}$/, "Please enter a valid 10-digit mobile number")),
  pickup: z.enum(TAKEAWAY_PICKUP),
  note: z.string().trim().max(TAKEAWAY_NOTE_MAX).optional(),
  pay: z.enum(["ONLINE", "PICKUP"]),
  items: orderItemsSchema,
  // Bot ke liye jaal — insaan ko nahi dikhta
  company: z.string().max(100).optional(),
});

const HOUR = 60 * 60_000;
const DAY = 24 * HOUR;

function pickupText(pickup: (typeof TAKEAWAY_PICKUP)[number]) {
  if (pickup === "ASAP") return "Pickup: as soon as it is ready";
  const at = new Date(Date.now() + Number(pickup) * 60_000);
  return `Pickup around ${at.toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit" })}`;
}

export async function POST(request: Request, { params }: { params: Promise<{ name: string }> }) {
  try {
    const { name } = await params;
    const site = SITE_NAME_RE.test(name) ? await getPublicSite(name) : null;
    if (!site || !site.takeaway) return jsonError("Online orders are not open on this website", 404);

    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError(parsed.error.issues[0]?.message || "Please check the details", 400);
    const d = parsed.data;
    if (d.company) return NextResponse.json({ success: true });

    const tooMany = "Too many orders. Please call the restaurant, or try again later.";
    if (!(await rateLimit(`siteorder:ip:${clientIp(request)}`, 12, HOUR))) return jsonError(tooMany, 429);
    if (!(await rateLimit(`siteorder:ph:${site.restaurantId}:${d.phone}`, 8, DAY))) return jsonError(tooMany, 429);
    if (!(await rateLimit(`siteorder:r:${site.restaurantId}`, 400, DAY))) return jsonError(tooMany, 429);

    // Payment ka tareeka abhi ke settings se (site ka cache 5 minute purana ho sakta hai)
    const settings = await getPaymentSettings(site.restaurantId);
    const online = onlineMode(settings);
    const row = await db.businessSite.findUnique({ where: { restaurantId: site.restaurantId }, select: { takeaway: true, payAtPickup: true } });
    if (!row?.takeaway) return jsonError("Online orders are not open on this website", 404);
    if (d.pay === "ONLINE" && !online) return jsonError("Online payment is not available right now. Please call the restaurant.", 400);
    if (d.pay === "PICKUP") {
      if (!row.payAtPickup) return jsonError("Please pay online to place this order.", 400);
      // Bina payment ke order — ek number se din mein 3 hi
      if (!(await rateLimit(`siteorder:cod:${site.restaurantId}:${d.phone}`, 3, DAY))) return jsonError("You have placed several orders today. Please pay online, or call the restaurant.", 429);
    }

    const r = await db.restaurant.findUnique({ where: { id: site.restaurantId }, select: { name: true, taxPercent: true } });
    if (!r) return jsonError("Online orders are not open on this website", 404);
    // Phone ki pehchan nahi hui (koi OTP nahi), isliye member wali chhoot nahi — sirf chalu offer
    const priced = await priceItems(site.outletId, d.items, Number(r.taxPercent) || 0, site.restaurantId);
    if (priced.total < 1) return jsonError("This order is too small to place online.", 400);

    const started = await startCheckout({
      restaurantId: site.restaurantId,
      outletId: site.outletId,
      businessName: r.name,
      kind: "TAKEAWAY",
      mode: d.pay === "ONLINE" ? online! : "COUNTER",
      amount: priced.total,
      name: d.name,
      phone: d.phone,
      payload: { priced, pickup: pickupText(d.pickup), note: d.note || null },
    });
    return NextResponse.json({
      success: true,
      data: { checkoutId: started.id, subtotal: priced.subtotal, discount: priced.discount, offerName: priced.offerName, tax: priced.tax, total: priced.total, razorpay: started.razorpay },
    });
  } catch (error) {
    if (error instanceof OrderError) return jsonError(error.message, 400);
    if (error instanceof CheckoutError) return jsonError(error.message, 502);
    console.error("Site order error:", error);
    return jsonError("Something went wrong. Please call the restaurant.", 500);
  }
}
