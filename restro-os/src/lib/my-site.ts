import { unstable_cache, revalidateTag } from "next/cache";
import { del } from "@vercel/blob";
import { db } from "@/lib/db";
import { blobConfigured } from "@/lib/menu-images";
import { restaurantHasAccess } from "@/lib/subscription";
import { listOutlets } from "@/lib/outlets";
import { sitePreview } from "@/lib/site-preview";
import { isOwnSitePhoto } from "@/lib/my-site-rules";
import { getPaymentSettings } from "@/lib/payments";
import { onlineMode } from "@/lib/site-checkout";

// Restaurant ki apni website — aadant28.in/<name> (middleware.ts us pate ko /site/<name> page pe bhejta hai). Jaankari "My Website" screen se (business_sites, site_photos);
// naam / logo / address / menu restaurant ke data se apne aap. Abhi sirf preview wale restaurants (lib/site-preview.ts).
// (Hotel ki site hotel-os mein hai: wahi chhota pata, andar /hotel/site/<name>, wahi do tables.)

export function sitePath(name: string) {
  return `/${name}`;
}

const siteTag = (name: string) => `my-site:${name}`;

// Owner ne kuch badla / site band ki — site turant nayi
export function refreshSite(...names: (string | null | undefined)[]) {
  for (const n of names) if (n) revalidateTag(siteTag(n));
}

export async function deleteSitePhotoFiles(urls: (string | null | undefined)[], restaurantId: string) {
  const own = urls.filter((u): u is string => !!u && isOwnSitePhoto(u, restaurantId));
  if (!own.length || !blobConfigured()) return;
  await del(own).catch((error) => console.error("Delete site photo error:", error));
}

// Site ke page ka data (menu chhod ke — woh getPublicMenu se) — sirf published + chalu restaurant + plan active.
// Nahi toh null (page "not available").
async function loadSite(name: string) {
  const site = await db.businessSite.findUnique({ where: { name } });
  if (!site || !site.published) return null;
  const r = await db.restaurant.findFirst({
    where: { id: site.restaurantId, isActive: true, businessType: "RESTAURANT" },
    select: { id: true, name: true, logo: true, description: true, address: true, city: true, phone: true, email: true, whatsappNumber: true, instagramUrl: true, facebookUrl: true, currency: true },
  });
  if (!r) return null;
  if (!(await sitePreview(r.id)) || !(await restaurantHasAccess(r.id))) return null;
  const main = (await listOutlets(r.id))[0];
  if (!main) return null;

  const [outlet, pay, photos] = await Promise.all([
    db.outlet.findUnique({ where: { id: main.id }, select: { address: true, city: true, phone: true } }),
    getPaymentSettings(r.id),
    db.sitePhoto.findMany({ where: { restaurantId: r.id }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }], select: { url: true, caption: true } }),
  ]);

  return {
    name: site.name,
    // Sirf server ke liye (menu / booking) — page inhe browser ko nahi bhejta
    restaurantId: r.id,
    outletId: main.id,
    tagline: site.tagline,
    about: site.about || r.description,
    mapUrl: site.mapUrl,
    coverUrl: site.coverUrl,
    timings: site.timings,
    tableBooking: site.tableBooking,
    theme: site.theme,
    // Payment — restaurant ke Payments settings se (Razorpay juda hai ya nahi). Order ke waqt server dobara jaanchta hai.
    payOnline: !!onlineMode(pay),
    payAtPickup: site.payAtPickup,
    // Parcel order tabhi jab koi payment ka tareeka ho
    takeaway: site.takeaway && (!!onlineMode(pay) || site.payAtPickup),
    // Booking rakam tabhi jab online payment chalu ho; nahi toh purana request wala tareeka
    tableDeposit: onlineMode(pay) ? Number(site.tableDeposit) : 0,
    business: {
      name: r.name,
      logo: r.logo,
      address: outlet?.address || r.address,
      city: outlet?.city || r.city,
      phone: outlet?.phone || r.phone,
      email: r.email,
      whatsapp: r.whatsappNumber,
      instagram: r.instagramUrl,
      facebook: r.facebookUrl,
      currency: r.currency,
    },
    // Cover wali photo gallery mein dobara nahi
    gallery: photos.filter((p) => p.url !== site.coverUrl),
  };
}

export type PublicSite = NonNullable<Awaited<ReturnType<typeof loadSite>>>;

// 5 minute cache — har visit pe database nahi. Owner save kare toh turant naya (refreshSite). Plan khatam / restaurant
// band ho toh zyada se zyada 5 minute mein site band.
export function getPublicSite(name: string) {
  return unstable_cache(() => loadSite(name), ["my-site", name], { revalidate: 300, tags: [siteTag(name)] })();
}
