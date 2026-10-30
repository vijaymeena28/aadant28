import { z } from "zod";
import { MAX_ID_PHOTOS } from "@/lib/hotel/id-photos";
import type { OtherGuest } from "@/lib/hotel/other-guests";

// QR booking aur pre check-in — har guest ka card aur ID photos ki ek jaisi jaanch (server)

const MAX_PHOTO_BYTES = 1.5 * 1024 * 1024;

// Browser chhota karke bhejta hai — data:image/jpeg;base64,... guest: 0 = main guest, 1.. = otherGuests[n-1]
export const idPhotosSchema = z
  .array(z.object({ data: z.string().min(1), guest: z.number().int().min(0).max(MAX_ID_PHOTOS) }))
  .max(MAX_ID_PHOTOS, `You can add up to ${MAX_ID_PHOTOS} ID photos`);

// Har guest ka card (adults - 1 adult + saare bachhe) aur har adult ki kam se kam ek photo — galti ho toh message
export function checkGuestCards(adults: number, children: number, others: OtherGuest[], photos: { guest: number }[]) {
  const otherAdults = others.filter((g) => !g.child).length;
  if (otherAdults !== adults - 1 || others.length - otherAdults !== children) return "Please fill the details of every guest";
  if (photos.some((p) => p.guest > others.length)) return "Please check the ID photos of your guests";
  const needPhoto = [0, ...others.flatMap((g, i) => (g.child ? [] : [i + 1]))];
  const missing = needPhoto.find((n) => !photos.some((p) => p.guest === n));
  return missing !== undefined ? `Please add the ID photo of guest ${missing + 1}` : null;
}

// data URL → DB mein rakhne layak; galti ho toh message
export function decodeIdPhotos(photos: { data: string; guest: number }[]) {
  const docs: { mimeType: string; data: Buffer; guestIndex: number }[] = [];
  for (const p of photos) {
    const m = p.data.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
    if (!m) return { error: "ID photo must be a JPG, PNG or WebP image" } as const;
    const data = Buffer.from(m[2], "base64");
    if (data.length > MAX_PHOTO_BYTES) return { error: "An ID photo is too large. Please take a smaller photo." } as const;
    docs.push({ mimeType: m[1], data, guestIndex: p.guest });
  }
  return { docs } as const;
}
