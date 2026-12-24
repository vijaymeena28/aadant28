import { unstable_cache, revalidateTag } from "next/cache";
import { del } from "@vercel/blob";
import { db } from "@/lib/db";
import { blobConfigured } from "@/lib/menu-images";
import { restaurantHasAccess } from "@/lib/subscription";
import { listOutlets } from "@/lib/outlets";
import { hotelPreview } from "@/lib/hotel/preview";
import { newToken } from "@/lib/hotel/requests";
import { advancePercentOf, isOwnSitePhoto } from "@/lib/hotel/site-rules";
import { getPaySettings, payOptions } from "@/lib/hotel/pay";

// Hotel ki apni website — aadant28.in/<name> (restro-os middleware us pate ko yahan /hotel/site/<name> pe bhejta hai). Jaankari "My Website" screen se (business_sites, site_photos);
// naam / logo / room types / rate hotel ke data se apne aap. Abhi sirf preview wale hotels (lib/hotel/preview.ts).

export const WEBSITE_QR_LABEL = "Website";

export function sitePath(name: string) {
  // Chhota pata (basePath ke bahar) — <Link> mein mat daalna (woh /hotel jod deta hai), sirf <a> / poora link
  return `/${name}`;
}

const siteTag = (name: string) => `hotel-site:${name}`;

// Owner ne kuch badla / publish band kiya — site turant nayi
export function refreshSite(...names: (string | null | undefined)[]) {
  for (const n of names) if (n) revalidateTag(siteTag(n));
}

// "Book now" ka booking QR (label "Website") — main property pe; na ho / band ho toh naya
export async function ensureWebsiteQr(restaurantId: string, currentId: string | null) {
  const main = (await listOutlets(restaurantId))[0];
  if (!main) return null;
  if (currentId) {
    const qr = await db.bookingQr.findFirst({ where: { id: currentId, restaurantId, outletId: main.id, isActive: true }, select: { id: true } });
    if (qr) return qr.id;
  }
  const old = await db.bookingQr.findFirst({ where: { restaurantId, outletId: main.id, label: WEBSITE_QR_LABEL, isActive: true }, select: { id: true } });
  if (old) return old.id;
  const made = await db.bookingQr.create({ data: { restaurantId, outletId: main.id, label: WEBSITE_QR_LABEL, token: newToken() }, select: { id: true } });
  return made.id;
}

export async function deleteSitePhotoFiles(urls: (string | null | undefined)[], restaurantId: string) {
  const own = urls.filter((u): u is string => !!u && isOwnSitePhoto(u, restaurantId));
  if (!own.length || !blobConfigured()) return;
  await del(own).catch((error) => console.error("Delete site photo error:", error));
}

// Site ke page ka saara data — sirf published + chalu hotel + plan active. Nahi toh null (page "not found").
async function loadSite(name: string) {
  const site = await db.businessSite.findUnique({ where: { name } });
  if (!site || !site.published) return null;
  const hotel = await db.restaurant.findFirst({
    where: { id: site.restaurantId, isActive: true, businessType: "HOTEL" },
    select: { id: true, name: true, logo: true, address: true, city: true, phone: true, email: true, whatsappNumber: true, instagramUrl: true, facebookUrl: true, checkInTime: true, checkOutTime: true },
  });
  if (!hotel) return null;
  if (!(await hotelPreview(hotel.id)) || !(await restaurantHasAccess(hotel.id))) return null;
  const main = (await listOutlets(hotel.id))[0];
  if (!main) return null;

  const [outlet, types, rooms, photos, qr] = await Promise.all([
    db.outlet.findUnique({ where: { id: main.id }, select: { address: true, city: true, phone: true } }),
    db.roomType.findMany({
      where: { outletId: main.id, isActive: true },
      orderBy: [{ sortOrder: "asc" }, { baseRate: "asc" }],
      select: { id: true, name: true, description: true, amenities: true, maxAdults: true, maxChildren: true, baseRate: true },
    }),
    db.room.groupBy({ by: ["roomTypeId"], where: { outletId: main.id, isActive: true }, _count: true }),
    db.sitePhoto.findMany({ where: { restaurantId: hotel.id }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }], select: { id: true, url: true, caption: true, roomTypeId: true } }),
    site.bookingQrId ? db.bookingQr.findFirst({ where: { id: site.bookingQrId, restaurantId: hotel.id, isActive: true }, select: { token: true } }) : null,
  ]);
  const hasRooms = new Set(rooms.filter((r) => r._count > 0).map((r) => r.roomTypeId));
  const typeIds = new Set(types.map((t) => t.id));

  return {
    name: site.name,
    tagline: site.tagline,
    about: site.about,
    mapUrl: site.mapUrl,
    coverUrl: site.coverUrl,
    theme: site.theme,
    bookToken: qr?.token ?? null,
    // "Pay karke book" chalu (owner ka switch + Razorpay juda) — advance ka pratishat
    instant: site.instantBooking && !!qr && payOptions(await getPaySettings(hotel.id)).razorpay ? { percent: advancePercentOf(site.advancePercent) } : null,
    hotel: {
      name: hotel.name,
      logo: hotel.logo,
      address: outlet?.address || hotel.address,
      city: outlet?.city || hotel.city,
      phone: outlet?.phone || hotel.phone,
      email: hotel.email,
      whatsapp: hotel.whatsappNumber,
      instagram: hotel.instagramUrl,
      facebook: hotel.facebookUrl,
      checkInTime: hotel.checkInTime,
      checkOutTime: hotel.checkOutTime,
    },
    // Sirf woh room types jinke room hain
    roomTypes: types
      .filter((t) => hasRooms.has(t.id))
      .map((t) => ({
        id: t.id,
        name: t.name,
        description: t.description,
        amenities: t.amenities,
        maxAdults: t.maxAdults,
        maxChildren: t.maxChildren,
        rate: Number(t.baseRate),
        photos: photos.filter((p) => p.roomTypeId === t.id).map((p) => p.url),
      })),
    // Gallery — jo kisi room type ki nahi; cover wali photo dobara nahi
    gallery: photos.filter((p) => (!p.roomTypeId || !typeIds.has(p.roomTypeId)) && p.url !== site.coverUrl).map((p) => ({ url: p.url, caption: p.caption })),
  };
}

export type PublicSite = NonNullable<Awaited<ReturnType<typeof loadSite>>>;

// 5 minute cache — har visit pe database nahi. Owner save kare toh turant naya (refreshSite). Plan khatam / hotel band
// ho toh zyada se zyada 5 minute mein site band.
export function getPublicSite(name: string) {
  return unstable_cache(() => loadSite(name), ["hotel-site", name], { revalidate: 300, tags: [siteTag(name)] })();
}
