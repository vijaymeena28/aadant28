import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { jsonError } from "@/lib/api";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { gymInfo, gymOpen } from "@/lib/gym-public";
import { isPushEndpoint, notifyMember } from "@/lib/push";

// Member page pe "Reminder on" — is phone pe renewal reminder ka notification (bina login, member link hi pehchaan)

const subSchema = z.object({
  t: z.string().min(8),
  endpoint: z.string().url().max(1000).refine(isPushEndpoint, "Invalid subscription"),
  keys: z.object({ p256dh: z.string().max(200), auth: z.string().max(100) }),
});

export async function POST(request: Request) {
  try {
    if (!(await rateLimit(`gym-mpush:${clientIp(request)}`, 20, 10 * 60_000))) return jsonError("Too many tries. Please wait.", 429);
    const parsed = subSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError("Could not turn on reminders on this phone", 400);
    const b = parsed.data;
    const m = await db.gymMember.findUnique({ where: { portalToken: b.t }, select: { id: true, name: true, restaurantId: true } });
    if (!m || !(await gymOpen(m.restaurantId))) return jsonError("This link is not valid any more", 404);
    // Ek phone ek hi member ka (ghar mein doosre ka link khola toh wahi)
    await db.gymMemberPush.upsert({
      where: { endpoint: b.endpoint },
      create: { endpoint: b.endpoint, p256dh: b.keys.p256dh, auth: b.keys.auth, memberId: m.id, restaurantId: m.restaurantId },
      update: { p256dh: b.keys.p256dh, auth: b.keys.auth, memberId: m.id, restaurantId: m.restaurantId },
    });
    const gym = await gymInfo(m.restaurantId);
    await notifyMember(m.id, {
      title: `${gym?.name ?? "Gym"}: reminders on ✅`,
      body: `Hi ${m.name.split(" ")[0]}, we will remind you here before your plan ends.`,
      url: `/gym/m/${b.t}`,
      tag: "gym-remind-on",
      quiet: true,
    });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Gym member push error:", error);
    return jsonError("Something went wrong", 500);
  }
}

export async function DELETE(request: Request) {
  try {
    const parsed = z.object({ t: z.string(), endpoint: z.string().max(1000) }).safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError("Invalid data", 400);
    const m = await db.gymMember.findUnique({ where: { portalToken: parsed.data.t }, select: { id: true } });
    if (m) await db.gymMemberPush.deleteMany({ where: { endpoint: parsed.data.endpoint, memberId: m.id } });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Gym member push DELETE error:", error);
    return jsonError("Something went wrong", 500);
  }
}
