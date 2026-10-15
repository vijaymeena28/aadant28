import { unstable_cache, revalidateTag } from "next/cache";
import { db } from "@/lib/db";

// WhatsApp / Instagram — admin panel ke Settings se badalte hain, website pe turant dikhte hain
const TAG = "site-settings";
const DEFAULT_WHATSAPP = "9057703502";

export interface SocialLinks {
  whatsapp: string; // 10-digit
  instagram: string; // username, bina @
  whatsappHref: string;
  instagramHref: string | null;
}

export function buildSocialLinks(whatsapp: string, instagram: string): SocialLinks {
  return {
    whatsapp,
    instagram,
    whatsappHref: `https://wa.me/91${whatsapp}?text=${encodeURIComponent("Hi AADANT28, I want to know more about your restaurant software.")}`,
    instagramHref: instagram ? `https://instagram.com/${instagram}` : null,
  };
}

export const getSocialLinks = unstable_cache(
  async (): Promise<SocialLinks> => {
    try {
      const rows = await db.siteSetting.findMany({ where: { key: { in: ["whatsapp", "instagram"] } } });
      const get = (k: string) => rows.find((r) => r.key === k)?.value ?? "";
      return buildSocialLinks(get("whatsapp") || DEFAULT_WHATSAPP, get("instagram"));
    } catch {
      return buildSocialLinks(DEFAULT_WHATSAPP, "");
    }
  },
  ["social-links"],
  { tags: [TAG], revalidate: 3600 }
);

export async function saveSocialLinks(whatsapp: string, instagram: string) {
  await db.$transaction([
    db.siteSetting.upsert({ where: { key: "whatsapp" }, create: { key: "whatsapp", value: whatsapp }, update: { value: whatsapp } }),
    db.siteSetting.upsert({ where: { key: "instagram" }, create: { key: "instagram", value: instagram }, update: { value: instagram } }),
  ]);
  revalidateTag(TAG);
}
