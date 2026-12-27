import crypto from "crypto";
import { db } from "@/lib/db";
import { BUSINESS } from "@/lib/business";
import { sendEmail, emailLayout } from "@/lib/email";

// AADANT28 ka apna WhatsApp Cloud API number (+91 72401 90458) — Admin → WhatsApp inbox
// Vercel: WHATSAPP_TOKEN, WHATSAPP_APP_SECRET, WHATSAPP_VERIFY_TOKEN, WHATSAPP_PHONE_NUMBER_ID
// Meta → App → WhatsApp → Configuration → Callback URL: <APP_URL>/api/webhooks/whatsapp, field "messages"

const clean = (v: string | undefined) => (v ?? "").trim().replace(/^["']+|["']+$/g, "").trim();
const GRAPH = "https://graph.facebook.com/v21.0";
export const waPhoneId = () => clean(process.env.WHATSAPP_PHONE_NUMBER_ID);
const waToken = () => clean(process.env.WHATSAPP_TOKEN);
export const waVerifyToken = () => clean(process.env.WHATSAPP_VERIFY_TOKEN);
const waAppSecret = () => clean(process.env.WHATSAPP_APP_SECRET);

// Customer ke aakhri message ke 24 ghante tak hi normal jawab ja sakta hai (WhatsApp ka rule)
export const REPLY_WINDOW_MS = 24 * 60 * 60 * 1000;

// Pehli baar message karne wale ko apne aap ye jawab (har number ko ek hi baar)
const businessWa = BUSINESS.phone.replace(/\D/g, "");
export const AUTO_REPLY =
  `Dhanyavaad! 🙏 Aapka message mil gaya hai, AADANT28 team jaldi jawab degi.\n\n` +
  `Abhi baat karni ho to is number par WhatsApp/call karein: ${BUSINESS.phone}\n👉 https://wa.me/${businessWa}`;

// Meta ka X-Hub-Signature-256 = "sha256=" + HMAC(App Secret, raw body)
export function verifyMetaSignature(raw: string, header: string | null) {
  const secret = waAppSecret();
  if (!secret || !header?.startsWith("sha256=")) return false;
  const expected = crypto.createHmac("sha256", secret).update(raw, "utf8").digest("hex");
  const got = header.slice(7);
  if (got.length !== expected.length) return false;
  return crypto.timingSafeEqual(Buffer.from(got, "hex"), Buffer.from(expected, "hex"));
}

export function waConfigured() {
  return !!(waToken() && waPhoneId() && waAppSecret());
}

// Text bhejna — wamid ya Meta ki galti
export async function sendWaText(to: string, body: string): Promise<{ ok: true; wamid: string } | { ok: false; code?: number; error: string }> {
  if (!waToken() || !waPhoneId()) return { ok: false, error: "WhatsApp is not set up on the server (WHATSAPP_TOKEN / WHATSAPP_PHONE_NUMBER_ID)." };
  try {
    const res = await fetch(`${GRAPH}/${waPhoneId()}/messages`, {
      method: "POST",
      headers: { Authorization: `Bearer ${waToken()}`, "Content-Type": "application/json" },
      body: JSON.stringify({ messaging_product: "whatsapp", recipient_type: "individual", to, type: "text", text: { body, preview_url: true } }),
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok || !j?.messages?.[0]?.id) {
      const e = j?.error || {};
      const code: number | undefined = typeof e.code === "number" ? e.code : undefined;
      // 131047 = 24 ghante nikal gaye; baaki galti admin alert ke liye log
      if (code !== 131047) console.error("WhatsApp send failed:", res.status, e.code, e.error_subcode, e.message);
      return { ok: false, code, error: code === 131047 ? "24 hours have passed since the customer's last message, so WhatsApp allows only an approved template now." : e.message || `WhatsApp error ${res.status}` };
    }
    return { ok: true, wamid: j.messages[0].id as string };
  } catch (err) {
    console.error("WhatsApp send error:", err);
    return { ok: false, error: "Could not reach WhatsApp (network error)." };
  }
}

// Webhook ke message ko ek line text me (photo/voice ka sirf naam)
type IncomingMsg = {
  id: string;
  from: string;
  type: string;
  text?: { body?: string };
  button?: { text?: string };
  interactive?: { button_reply?: { title?: string }; list_reply?: { title?: string } };
  image?: { caption?: string };
  video?: { caption?: string };
  document?: { caption?: string; filename?: string };
  location?: { name?: string; address?: string; latitude?: number; longitude?: number };
  reaction?: { emoji?: string };
};

function describe(m: IncomingMsg): { kind: string; body: string } {
  switch (m.type) {
    case "text":
      return { kind: "text", body: m.text?.body ?? "" };
    case "button":
      return { kind: "button", body: m.button?.text ?? "" };
    case "interactive":
      return { kind: "button", body: m.interactive?.button_reply?.title ?? m.interactive?.list_reply?.title ?? "" };
    case "image":
      return { kind: "image", body: `📷 Photo${m.image?.caption ? `: ${m.image.caption}` : ""}` };
    case "video":
      return { kind: "video", body: `🎬 Video${m.video?.caption ? `: ${m.video.caption}` : ""}` };
    case "audio":
      return { kind: "audio", body: "🎤 Voice message" };
    case "document":
      return { kind: "document", body: `📄 File${m.document?.filename ? `: ${m.document.filename}` : ""}` };
    case "sticker":
      return { kind: "sticker", body: "🙂 Sticker" };
    case "location": {
      const l = m.location;
      return { kind: "location", body: `📍 Location${l?.name || l?.address ? `: ${[l?.name, l?.address].filter(Boolean).join(", ")}` : l?.latitude ? `: ${l.latitude}, ${l.longitude}` : ""}` };
    }
    case "reaction":
      return { kind: "other", body: `Reaction ${m.reaction?.emoji ?? ""}`.trim() };
    default:
      return { kind: "other", body: `(${m.type} message — open WhatsApp Manager to see it)` };
  }
}

type WebhookValue = {
  metadata?: { phone_number_id?: string };
  contacts?: { wa_id?: string; profile?: { name?: string } }[];
  messages?: IncomingMsg[];
  statuses?: { id: string; status: string }[];
};

// Ek webhook ka saara kaam: naye message save, auto-jawab, email alert, bheje gaye ka status
export async function handleWaWebhook(payload: { entry?: { changes?: { field?: string; value?: WebhookValue }[] }[] }) {
  for (const entry of payload.entry ?? []) {
    for (const change of entry.changes ?? []) {
      const v = change.value;
      if (change.field !== "messages" || !v) continue;
      // Sirf apna API number — koi aur number isi app se juda ho toh uske message yahan nahi
      if (waPhoneId() && v.metadata?.phone_number_id !== waPhoneId()) continue;

      for (const s of v.statuses ?? []) {
        if (["sent", "delivered", "read", "failed"].includes(s.status)) {
          await db.waInboxMessage.updateMany({ where: { wamid: s.id, direction: "OUT" }, data: { status: s.status } });
        }
      }

      for (const m of v.messages ?? []) {
        const waId = (m.from || "").replace(/\D/g, "");
        if (!waId || !m.id) continue;
        const name = v.contacts?.find((c) => c.wa_id === m.from)?.profile?.name?.slice(0, 100) || null;
        const { kind, body } = describe(m);

        // Pehle se aaya (Meta kabhi webhook dobara bhejta hai) — kuch mat karo
        const exists = await db.waInboxMessage.findUnique({ where: { wamid: m.id }, select: { id: true } });
        if (exists) continue;

        const lastIn = await db.waInboxMessage.findFirst({ where: { waId, direction: "IN" }, orderBy: { createdAt: "desc" }, select: { createdAt: true } });
        await db.waInboxMessage.create({ data: { waId, name, direction: "IN", kind, body: body.slice(0, 4000), wamid: m.id } });

        // Auto-jawab: is number ko pehle kabhi nahi gaya ho tabhi
        const autoSent = await db.waInboxMessage.findFirst({ where: { waId, direction: "OUT", auto: true }, select: { id: true } });
        if (!autoSent && m.type !== "reaction") {
          const r = await sendWaText(waId, AUTO_REPLY);
          if (r.ok) await db.waInboxMessage.create({ data: { waId, direction: "OUT", kind: "text", body: AUTO_REPLY, wamid: r.wamid, status: "sent", auto: true } });
        }

        // Email alert — ek chat ka ghante me ek hi (Resend ki din ki limit bachane ke liye)
        if (!lastIn || Date.now() - lastIn.createdAt.getTime() > 60 * 60 * 1000) {
          await sendInboxAlert(waId, name, body).catch(() => {});
        }
      }
    }
  }
}

async function sendInboxAlert(waId: string, name: string | null, body: string) {
  const app = clean(process.env.APP_URL) || "https://www.aadant28.in";
  const esc = (t: string) => t.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] as string);
  const who = `${name ? `${name} ` : ""}+${waId}`;
  const short = body.length > 500 ? `${body.slice(0, 500)}…` : body;
  await sendEmail(
    BUSINESS.email,
    `WhatsApp message from ${who}`,
    emailLayout(
      "New WhatsApp message",
      `<p><b>${esc(who)}</b> sent a message to the AADANT28 WhatsApp number:</p>
       <p style="background:#f3f6fa;padding:12px;border-radius:8px;white-space:pre-wrap">${esc(short)}</p>
       <p><a href="${app}/admin/whatsapp">Open Admin → WhatsApp to reply</a> (reply within 24 hours of their last message).</p>`
    ),
    `${who} sent a WhatsApp message:\n\n${short}\n\nReply in Admin → WhatsApp: ${app}/admin/whatsapp (within 24 hours of their last message).`
  );
}
