import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { jsonError } from "@/lib/api";
import { requireAdmin } from "@/lib/admin";
import { logAdmin } from "@/lib/admin-log";
import { REPLY_WINDOW_MS, sendWaText } from "@/lib/wa-inbox";

// GET — Admin → WhatsApp inbox
//   ?count=1      → menu badge: kitne naye (bina dekhe) message
//   ?waId=91...   → ek chat ke saare message (aur unhe "dekha" mark)
//   (kuch nahi)   → chats ki list, naya pehle
export async function GET(request: Request) {
  try {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;
    const sp = new URL(request.url).searchParams;

    if (sp.get("count")) {
      const count = await db.waInboxMessage.count({ where: { direction: "IN", readAt: null } });
      return NextResponse.json({ success: true, data: { count } });
    }

    const waId = (sp.get("waId") || "").replace(/\D/g, "");
    if (waId) {
      const messages = await db.waInboxMessage.findMany({ where: { waId }, orderBy: { createdAt: "asc" }, take: 500 });
      await db.waInboxMessage.updateMany({ where: { waId, direction: "IN", readAt: null }, data: { readAt: new Date() } });
      return NextResponse.json({ success: true, data: messages });
    }

    // Har chat ki aakhri baat — haal ke 3000 message se (kaafi hai; purani chats neeche chali jaati hain)
    const recent = await db.waInboxMessage.findMany({
      orderBy: { createdAt: "desc" },
      take: 3000,
      select: { waId: true, name: true, direction: true, body: true, readAt: true, createdAt: true },
    });
    const chats = new Map<string, { waId: string; name: string | null; lastBody: string; lastAt: Date; lastDirection: string; unread: number; lastInAt: Date | null }>();
    for (const m of recent) {
      let c = chats.get(m.waId);
      if (!c) {
        c = { waId: m.waId, name: null, lastBody: m.body, lastAt: m.createdAt, lastDirection: m.direction, unread: 0, lastInAt: null };
        chats.set(m.waId, c);
      }
      if (!c.name && m.name) c.name = m.name;
      if (m.direction === "IN") {
        if (!c.lastInAt) c.lastInAt = m.createdAt;
        if (!m.readAt) c.unread++;
      }
    }
    return NextResponse.json({ success: true, data: [...chats.values()] });
  } catch (error) {
    console.error("WhatsApp inbox load failed:", error);
    return jsonError("Could not load WhatsApp messages", 500);
  }
}

const postSchema = z.object({ waId: z.string().regex(/^\d{8,15}$/), text: z.string().trim().min(1).max(4000) });

// POST — admin ka jawab (sirf customer ke aakhri message ke 24 ghante ke andar)
export async function POST(request: Request) {
  try {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;
    const parsed = postSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError("Write a message first", 400);
    const { waId, text } = parsed.data;

    const lastIn = await db.waInboxMessage.findFirst({ where: { waId, direction: "IN" }, orderBy: { createdAt: "desc" }, select: { createdAt: true } });
    if (!lastIn) return jsonError("This number has not messaged us, so a normal reply cannot be sent", 400);
    if (Date.now() - lastIn.createdAt.getTime() > REPLY_WINDOW_MS) {
      return jsonError("24 hours have passed since their last message. WhatsApp allows only an approved template now.", 400);
    }

    const r = await sendWaText(waId, text);
    if (!r.ok) return jsonError(r.error, 400);
    const msg = await db.waInboxMessage.create({ data: { waId, direction: "OUT", kind: "text", body: text, wamid: r.wamid, status: "sent" } });
    await logAdmin(request, auth.admin.id, "WHATSAPP_REPLY", "WaInboxMessage", msg.id, { waId });
    return NextResponse.json({ success: true, data: msg });
  } catch (error) {
    console.error("WhatsApp reply failed:", error);
    return jsonError("Could not send the reply", 500);
  }
}
