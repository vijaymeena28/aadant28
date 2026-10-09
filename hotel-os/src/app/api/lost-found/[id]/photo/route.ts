import { db } from "@/lib/db";
import { jsonError, requireAuth } from "@/lib/api";

// Lost item ki photo — sirf login staff
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAuth("housekeeping");
  if (auth.error) return auth.error;
  const { ctx } = auth;
  const { id } = await params;
  const item = await db.lostItem.findFirst({ where: { id, outletId: ctx.outletId }, select: { photo: true, photoMime: true } });
  if (!item?.photo || !item.photoMime) return jsonError("No photo", 404);
  return new Response(new Uint8Array(item.photo), {
    headers: { "Content-Type": item.photoMime, "Cache-Control": "private, max-age=3600", "X-Content-Type-Options": "nosniff" },
  });
}
