import { del } from "@vercel/blob";

// Dish photos Vercel Blob mein — DB mein sirf URL. Har restaurant ka apna folder: menu/<restaurantId>/

export function blobConfigured() {
  return !!process.env.BLOB_READ_WRITE_TOKEN;
}

export function menuImagePrefix(restaurantId: string) {
  return `menu/${restaurantId}/`;
}

// URL hamare Blob store ka aur isi restaurant ke folder ka hai? (koi bahar ka link save na ho)
export function isOwnMenuImage(url: string, restaurantId: string) {
  try {
    const u = new URL(url);
    return (
      u.protocol === "https:" &&
      u.hostname.endsWith(".public.blob.vercel-storage.com") &&
      u.pathname.startsWith(`/${menuImagePrefix(restaurantId)}`)
    );
  } catch {
    return false;
  }
}

// Purani photo hatao — fail ho toh bhi item save rahe (sirf storage mein ek file bachi rahegi)
export async function deleteMenuImages(urls: (string | null | undefined)[], restaurantId: string) {
  const own = urls.filter((u): u is string => !!u && isOwnMenuImage(u, restaurantId));
  if (!own.length || !blobConfigured()) return;
  try {
    await del(own);
  } catch (error) {
    console.error("Delete menu photo error:", error);
  }
}
