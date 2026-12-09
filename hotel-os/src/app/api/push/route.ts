import { NextResponse } from "next/server";
import { z } from "zod";
import { isPushEndpoint } from "@/lib/push";
import { db } from "@/lib/db";
import { requireAuth, jsonError } from "@/lib/api";

const subscribeSchema = z.object({
  endpoint: z.string().url().max(1000).refine(isPushEndpoint, "Invalid subscription"),
  keys: z.object({
    p256dh: z.string().min(1).max(500),
    auth: z.string().min(1).max(200),
  }),
});

// POST — Is phone/browser ko hotel notifications ke liye register karo (roz ka report, nayi request)
export async function POST(request: Request) {
  try {
    const auth = await requireAuth("hr");
    if (auth.error) return auth.error;
    const { ctx } = auth;

    const parsed = subscribeSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError("Invalid subscription", 400);
    const { endpoint, keys } = parsed.data;

    await db.pushSubscription.upsert({
      where: { endpoint },
      update: {
        userId: ctx.userId,
        restaurantId: ctx.restaurantId,
        p256dh: keys.p256dh,
        auth: keys.auth,
      },
      create: {
        userId: ctx.userId,
        restaurantId: ctx.restaurantId,
        endpoint,
        p256dh: keys.p256dh,
        auth: keys.auth,
        userAgent: request.headers.get("user-agent")?.slice(0, 300) || null,
      },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Push subscribe error:", error);
    return jsonError("Something went wrong", 500);
  }
}

// DELETE — Is device pe notifications band
export async function DELETE(request: Request) {
  try {
    const auth = await requireAuth("hr");
    if (auth.error) return auth.error;
    const { ctx } = auth;

    const { endpoint } = await request.json().catch(() => ({}));
    if (endpoint) {
      await db.pushSubscription.deleteMany({ where: { endpoint, userId: ctx.userId } });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Push unsubscribe error:", error);
    return jsonError("Something went wrong", 500);
  }
}
