import { db } from "@/lib/db";
import { gymSettings } from "@/lib/gym";

// Public (bina login) pages ka gym info — counter QR / join page / member portal

export async function gymByCounterToken(token: string) {
  const s = await db.gymSettings.findUnique({ where: { counterToken: token } });
  if (!s) return null;
  return gymInfo(s.restaurantId);
}

export async function gymBySlug(slug: string) {
  const r = await db.restaurant.findUnique({ where: { slug }, select: { id: true, businessType: true, isActive: true } });
  if (!r || r.businessType !== "GYM" || !r.isActive) return null;
  return gymInfo(r.id);
}

// Gym band hai (owner ne account delete maanga, ya band kiya gaya) toh member ke link se kuch naya save nahi hota
export async function gymOpen(restaurantId: string) {
  const r = await db.restaurant.findUnique({ where: { id: restaurantId }, select: { isActive: true } });
  return !!r?.isActive;
}

export async function gymInfo(restaurantId: string) {
  const [r, s, pay, outlet] = await Promise.all([
    db.restaurant.findUnique({
      where: { id: restaurantId },
      select: {
        id: true, name: true, slug: true, logo: true, address: true, city: true, phone: true, isActive: true, businessType: true,
        googleReviewUrl: true, instagramUrl: true, facebookUrl: true, whatsappNumber: true,
      },
    }),
    gymSettings(restaurantId),
    db.paymentSettings.findUnique({ where: { restaurantId }, select: { upiEnabled: true, upiId: true, upiPayeeName: true } }),
    // Public page main branch ka (har branch ka alag counter QR nahi — member apni branch ka khud)
    db.outlet.findFirst({ where: { restaurantId, isActive: true }, orderBy: { createdAt: "asc" }, select: { id: true } }),
  ]);
  if (!r || !r.isActive || r.businessType !== "GYM") return null;
  return {
    id: r.id,
    outletId: outlet?.id ?? "",
    name: r.name,
    slug: r.slug,
    logo: r.logo,
    address: [r.address, r.city].filter(Boolean).join(", ") || null,
    phone: r.phone,
    googleReviewUrl: r.googleReviewUrl,
    instagramUrl: r.instagramUrl,
    facebookUrl: r.facebookUrl,
    youtubeUrl: s.youtubeUrl,
    whatsappGroupUrl: s.whatsappGroupUrl,
    whatsappNumber: r.whatsappNumber,
    timings: s.timings,
    referralReward: s.referralReward,
    renewalOffer: s.renewalOffer,
    qrCheckIn: s.qrCheckIn,
    allowExpiredEntry: s.allowExpiredEntry,
    upi: pay?.upiEnabled && pay.upiId ? { id: pay.upiId, name: pay.upiPayeeName || r.name } : null,
  };
}

export type GymPublic = NonNullable<Awaited<ReturnType<typeof gymInfo>>>;

// Browser ko bhejne layak (andar ke id nahi)
export function publicGym(g: GymPublic) {
  const rest: Partial<GymPublic> = { ...g };
  delete rest.id;
  delete rest.outletId;
  delete rest.allowExpiredEntry;
  return rest as Omit<GymPublic, "id" | "outletId" | "allowExpiredEntry">;
}
