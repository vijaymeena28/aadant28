import type { BusinessType, Coupon, Plan } from "@prisma/client";
import { db } from "@/lib/db";

// SHARED (restro-os + hotel-os same copy) — plan ka asli price, sale offer aur coupon.
// Payment ka amount hamesha yahin se banta hai — browser ka bheja price kabhi nahi.

// Razorpay ₹1 se kam ka order nahi leta
const MIN_PRICE = 1;

const round2 = (n: number) => Math.round(n * 100) / 100;

// season = Christmas + New Year wala offer laga hai (us pe coupon nahi chalta)
export type OfferInfo = { listPrice: number; price: number; offerLabel: string | null; offerEndsAt: Date | null; season?: boolean };

// Christmas + New Year offer (25 Dec 2026 – 2 Jan 2027, India time): har app ka Yearly plan ₹5,555.
// Tareekh se apne aap shuru aur band hota hai — admin ya database mein kuch nahi badalna. Kata hua price ₹11,999
// (poora daam) dikhta hai aur % usi se banta hai. Is offer pe coupon nahi lagta (checkoutPrice dekho).
export const SEASON_OFFER = {
  startsAt: new Date("2026-12-25T00:00:00+05:30"),
  endsAt: new Date("2027-01-02T23:59:59+05:30"),
  yearlyPrice: 5555,
  listPrice: 11999,
  label: "Christmas + New Year",
};

// Sirf laptop pe test ke liye — live pe hamesha asli time
function offerNow() {
  const fake = process.env.NODE_ENV !== "production" ? process.env.SEASON_OFFER_TEST_NOW : undefined;
  return fake ? new Date(fake) : new Date();
}

export const seasonOfferLive = (now = offerNow()) => now >= SEASON_OFFER.startsAt && now <= SEASON_OFFER.endsAt;

// Home page ke bade offer ke liye — chalu ho tab hi
export function getSeasonOffer(now = offerNow()) {
  if (!seasonOfferLive(now)) return null;
  const { yearlyPrice: price, listPrice, endsAt } = SEASON_OFFER;
  return {
    price,
    listPrice,
    save: listPrice - price,
    // Neeche ki taraf gol — jitna hai usse zyada % kabhi nahi dikhate
    percent: Math.floor(((listPrice - price) / listPrice) * 100),
    perMonth: Math.round(price / 12),
    endsAt: endsAt.toISOString(),
  };
}
export type SeasonOffer = NonNullable<ReturnType<typeof getSeasonOffer>>;

// Offer chalu hai toh offer price, warna normal price
export function planPrice(
  plan: Pick<Plan, "price" | "offerPrice" | "offerLabel" | "offerEndsAt" | "duration">,
  now = offerNow(),
): OfferInfo {
  const listPrice = Number(plan.price);
  const offer = plan.offerPrice == null ? null : Number(plan.offerPrice);
  const live = offer != null && offer < listPrice && offer >= MIN_PRICE && (!plan.offerEndsAt || plan.offerEndsAt > now);
  const current = live ? offer : listPrice;
  // Yearly plan + offer ke din + admin ka apna offer isse sasta na ho
  if (plan.duration >= 360 && seasonOfferLive(now) && SEASON_OFFER.yearlyPrice < current) {
    const s = getSeasonOffer(now)!;
    return { listPrice: s.listPrice, price: s.price, offerLabel: `${SEASON_OFFER.label} · ${s.percent}% off`, offerEndsAt: SEASON_OFFER.endsAt, season: true };
  }
  return live
    ? { listPrice, price: offer, offerLabel: plan.offerLabel || "Offer", offerEndsAt: plan.offerEndsAt }
    : { listPrice, price: listPrice, offerLabel: null, offerEndsAt: null };
}

export const normalizeCoupon = (code: string) => code.trim().toUpperCase().replace(/\s+/g, "");

// Coupon ki chhoot — offer wale price pe lagti hai; poore rupaye mein, final kam se kam ₹1
export function couponDiscount(coupon: Pick<Coupon, "discountType" | "value" | "maxDiscount">, price: number) {
  const value = Number(coupon.value);
  let off = coupon.discountType === "PERCENT" ? (price * value) / 100 : value;
  if (coupon.discountType === "PERCENT" && coupon.maxDiscount != null) off = Math.min(off, Number(coupon.maxDiscount));
  off = Math.round(Math.min(off, price - MIN_PRICE));
  return Math.max(0, off);
}

// Kitni baar use hua — coupon wali paid (ACTIVE) subscriptions
export function couponUses(couponId: string, userId?: string) {
  return db.subscription.count({ where: { couponId, status: "ACTIVE", ...(userId ? { userId } : {}) } });
}

// Coupon wala checkout kitni der tak coupon "rok ke" rakhta hai
export const COUPON_HOLD_MS = 2 * 60 * 60_000;

// Paid + abhi khule (doosre users ke) checkout — coupon ki maxUses limit ke liye
function couponHeld(couponId: string, me: string) {
  return db.subscription.count({
    where: {
      couponId,
      OR: [{ status: "ACTIVE" }, { status: "PENDING", userId: { not: me }, createdAt: { gte: new Date(Date.now() - COUPON_HOLD_MS) } }],
    },
  });
}

export type CouponCheck ={ ok: true; coupon: Coupon } | { ok: false; error: string };

// Code sahi, chalu, is app ka, limit ke andar aur is user ne pehle use nahi kiya — tab hi chalega
export async function findUsableCoupon(code: string, product: Plan["product"], userId: string): Promise<CouponCheck> {
  const coupon = await db.coupon.findUnique({ where: { code: normalizeCoupon(code) } });
  const now = new Date();
  if (!coupon || !coupon.isActive || (coupon.product && coupon.product !== product)) {
    return { ok: false, error: "This coupon code is not valid" };
  }
  if (coupon.startsAt && coupon.startsAt > now) return { ok: false, error: "This coupon is not active yet" };
  if (coupon.endsAt && coupon.endsAt < now) return { ok: false, error: "This coupon has expired" };
  // Limit mein paid (ACTIVE) ke saath abhi khule checkout (PENDING, COUPON_HOLD_MS ke andar) bhi gino — warna kai log ek
  // saath checkout khol ke "pehle 50" wala coupon 50 se zyada pe laga lete. Apna khud ka khula checkout nahi ginte
  // (wahi dobara khulta hai — subscription POST dekho).
  if (coupon.maxUses != null && (await couponHeld(coupon.id, userId)) >= coupon.maxUses) {
    return { ok: false, error: "This coupon has reached its limit" };
  }
  if (coupon.oncePerUser && (await couponUses(coupon.id, userId)) > 0) {
    return { ok: false, error: "You have already used this coupon" };
  }
  return { ok: true, coupon };
}

export const couponFitsPlan = (coupon: Pick<Coupon, "planIds">, planId: string) =>
  coupon.planIds.length === 0 || coupon.planIds.includes(planId);

// Plan + (optional) coupon → kitna lena hai
export function checkoutPrice(plan: Plan, coupon: Coupon | null) {
  const offer = planPrice(plan);
  // Christmas + New Year offer ke upar coupon nahi lagta
  const couponOff = coupon && !offer.season && couponFitsPlan(coupon, plan.id) ? couponDiscount(coupon, offer.price) : 0;
  const amount = round2(offer.price - couponOff);
  return { ...offer, couponOff, amount, discount: round2(offer.listPrice - amount) };
}

export type WebsiteOffer = {
  code: string;
  title: string;
  discountType: string;
  value: number;
  maxDiscount: number | null;
  endsAt: Date | null;
  // null = restaurant + hotel dono
  product: BusinessType | null;
};

// Landing / pricing pe event offer ki patti — admin ne "Show on website" kiya ho, chalu ho, dates ke andar,
// limit baaki ho. Kai hon toh sabse naya. product diya ho toh us app ka (ya dono wala)
export async function getWebsiteOffer(product?: BusinessType): Promise<WebsiteOffer | null> {
  const now = new Date();
  const rows = await db.coupon
    .findMany({
      where: {
        isActive: true,
        showOnWebsite: true,
        AND: [
          { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
          { OR: [{ endsAt: null }, { endsAt: { gt: now } }] },
          ...(product ? [{ OR: [{ product: null }, { product }] }] : []),
        ],
      },
      orderBy: { createdAt: "desc" },
      take: 5,
    })
    .catch(() => []);
  for (const c of rows) {
    if (c.maxUses != null && (await couponUses(c.id)) >= c.maxUses) continue;
    return {
      code: c.code,
      title: c.bannerText || "Special offer",
      discountType: c.discountType,
      value: Number(c.value),
      maxDiscount: c.maxDiscount == null ? null : Number(c.maxDiscount),
      endsAt: c.endsAt,
      product: c.product,
    };
  }
  return null;
}
