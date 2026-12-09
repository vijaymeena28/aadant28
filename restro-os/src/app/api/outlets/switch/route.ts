import { NextResponse } from "next/server";
import { z } from "zod";
import { sessionIsCurrent } from "@/lib/auth";
import { getLiveSession } from "@/lib/live-session";
import { getMembership, jsonError } from "@/lib/api";
import { listOutlets } from "@/lib/outlets";

// POST { outletId } — owner/manager branch badle. Plan check nahi (bina plan wali branch se bhi wapas aa sakein).
export async function POST(request: Request) {
  try {
    const session = await getLiveSession();
    if (!session.userId || !session.restaurantId) return jsonError("Not logged in", 401);
    const m = await getMembership(session.userId, session.restaurantId);
    if (!m || !m.isActive || !m.user.isActive || !sessionIsCurrent(session, m.user)) return jsonError("Please log in again", 401);
    if (m.outletId) return jsonError("You can only work in your own branch", 403);

    const parsed = z.object({ outletId: z.string().min(1).max(100) }).safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError("Invalid request", 400);
    const outlet = (await listOutlets(session.restaurantId)).find((o) => o.id === parsed.data.outletId);
    if (!outlet) return jsonError("Branch not found", 404);

    session.outletId = outlet.id;
    await session.save();
    return NextResponse.json({ success: true, data: { id: outlet.id, name: outlet.name } });
  } catch (error) {
    console.error("Outlet switch error:", error);
    return jsonError("Something went wrong", 500);
  }
}
