import { randomUUID } from "node:crypto";
import { del, put } from "@vercel/blob";
import { PHOTO_MAX_BYTES } from "@/lib/image-resize";

// Gym ki photos (member, join request, progress) — Vercel Blob mein; DB mein sirf link.
// Browser pehle hi 100 KB se kam kar deta hai (compressPhoto) aur data URL bhejta hai — yahan upload.
// Kal ko ImageKit / kahin aur jaana ho toh sirf ye file badlegi.

const DATA_URL = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/;

export function photoStoreReady() {
  return !!process.env.BLOB_READ_WRITE_TOKEN;
}

// Hamare Blob store ka link (bahar ka koi bhi URL photo mein nahi chalega)
export function isStoredPhoto(v: string | null | undefined): v is string {
  if (!v) return false;
  try {
    const u = new URL(v);
    return u.protocol === "https:" && u.hostname.endsWith(".public.blob.vercel-storage.com") && u.pathname.includes("/gym");
  } catch {
    return false;
  }
}

export class PhotoError extends Error {}

// data URL → Blob link. folder: "members" | "join" | "progress"
export async function savePhoto(dataUrl: string, restaurantId: string, folder: string) {
  const m = dataUrl.match(DATA_URL);
  if (!m) throw new PhotoError("Please choose a photo");
  const buf = Buffer.from(m[2], "base64");
  if (buf.length > PHOTO_MAX_BYTES) throw new PhotoError("Photo is too big — please choose it again");
  if (!photoStoreReady()) throw new PhotoError("Photo storage is not set up yet (BLOB_READ_WRITE_TOKEN missing)");
  // Laptop (dev) ki photos alag folder mein — live wali mein mix na hon
  const root = process.env.NODE_ENV === "production" ? "gym" : "gym-dev";
  const ext = m[1] === "jpeg" ? "jpg" : m[1];
  const blob = await put(`${root}/${restaurantId}/${folder}/${randomUUID()}.${ext}`, buf, {
    access: "public",
    contentType: `image/${m[1]}`,
    addRandomSuffix: true,
    // Photo badalti nahi (nayi photo = naya naam) — saal bhar cache
    cacheControlMaxAge: 60 * 60 * 24 * 365,
  });
  return blob.url;
}

// Purani photo hatao (badli / request reject / entry delete) — fail ho toh bhi kaam na ruke
export async function deletePhotos(urls: (string | null | undefined)[]) {
  const own = urls.filter(isStoredPhoto);
  if (!own.length || !photoStoreReady()) return;
  await del(own).catch((e) => console.error("Photo delete error:", (e as Error).message));
}

// Form se aayi photo → DB mein jaane wala value.
// undefined = chhua nahi; null = hatao; data URL = nayi upload; wahi purana link = rehne do.
export async function resolvePhoto(input: string | null | undefined, restaurantId: string, folder: string, old?: string | null) {
  if (input === undefined) return { value: undefined, remove: [] as string[] };
  if (input === null || input === "") return { value: null, remove: old ? [old] : [] };
  if (input === old) return { value: old, remove: [] };
  if (input.startsWith("data:")) {
    const url = await savePhoto(input, restaurantId, folder);
    return { value: url, remove: old ? [old] : [] };
  }
  throw new PhotoError("Please choose the photo again");
}
