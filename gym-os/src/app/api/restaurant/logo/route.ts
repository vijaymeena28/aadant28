import { getLiveSession } from "@/lib/live-session";
import { db } from "@/lib/db";

// Sidebar ke liye restaurant ka logo — image ki tarah. Browser cache karta hai;
// har baar sirf chhota sa check (ETag), logo badla ho tabhi poori photo dobara aati hai.
export async function GET(request: Request) {
  const session = await getLiveSession();
  if (!session.userId || !session.restaurantId) return new Response(null, { status: 401 });

  const meta = await db.restaurant.findUnique({
    where: { id: session.restaurantId },
    select: { updatedAt: true },
  });
  if (!meta) return new Response(null, { status: 404 });

  const etag = `"logo-${meta.updatedAt.getTime()}"`;
  const headers = { ETag: etag, "Cache-Control": "private, no-cache" };
  if (request.headers.get("if-none-match") === etag) return new Response(null, { status: 304, headers });

  const r = await db.restaurant.findUnique({ where: { id: session.restaurantId }, select: { logo: true } });
  const m = r?.logo?.match(/^data:(image\/(?:png|jpeg|webp));base64,(.+)$/);
  if (!m) return new Response(null, { status: 404, headers });

  return new Response(Buffer.from(m[2], "base64"), { headers: { ...headers, "Content-Type": m[1] } });
}
