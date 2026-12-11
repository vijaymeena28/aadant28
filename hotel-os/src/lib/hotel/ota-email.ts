import { createHmac, timingSafeEqual } from "crypto";
import { db } from "@/lib/db";
import { notifyHotel } from "@/lib/push";

// MakeMyTrip / Goibibo ke booking email — hotel apne Gmail se mmt-<token>@<INBOUND_EMAIL_DOMAIN> pe auto-forward karta hai.
// Resend (inbound) email lekar webhook bhejta hai → /hotel/api/inbound/email → yahan.
// .env: INBOUND_EMAIL_DOMAIN (jaise "in.aapkadomain.com"), RESEND_WEBHOOK_SECRET (whsec_...), RESEND_API_KEY (full access — email padhne ke liye)
// Abhi har email "review karo" list mein jaata hai; MMT ke asli email ke format se parsing baad mein judegi (parseOtaEmail).

const clean = (v: string | undefined) => (v ?? "").trim().replace(/^["']+|["']+$/g, "").trim();
export const inboundDomain = () => clean(process.env.INBOUND_EMAIL_DOMAIN).toLowerCase();
const webhookSecret = () => clean(process.env.RESEND_WEBHOOK_SECRET);
const apiKey = () => clean(process.env.RESEND_API_KEY);

export function inboundConfigured() {
  return !!(inboundDomain() && webhookSecret() && apiKey());
}

export const inboxAddress = (token: string) => (inboundDomain() ? `mmt-${token}@${inboundDomain()}` : null);

// Svix signature (Resend webhooks): HMAC-SHA256( "<id>.<timestamp>.<body>", base64(secret bina "whsec_") ), 5 minute ki chhoot
export function verifyResendWebhook(body: string, headers: Headers) {
  const id = headers.get("svix-id");
  const ts = headers.get("svix-timestamp");
  const sigs = headers.get("svix-signature");
  const secret = webhookSecret();
  if (!id || !ts || !sigs || !secret) return false;
  if (Math.abs(Date.now() / 1000 - Number(ts)) > 300) return false;
  const key = Buffer.from(secret.replace(/^whsec_/, ""), "base64");
  const expected = Buffer.from(createHmac("sha256", key).update(`${id}.${ts}.${body}`).digest("base64"));
  return sigs.split(" ").some((s) => {
    const [version, sig] = s.split(",");
    const given = Buffer.from(sig ?? "");
    return version === "v1" && given.length === expected.length && timingSafeEqual(given, expected);
  });
}

// HTML email → saada text (parsing aur dikhane ke liye)
export function htmlToText(html: string) {
  return html
    .replace(/<(style|script|head)[^>]*>[\s\S]*?<\/\1>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|tr|li|h\d|table)>/gi, "\n")
    .replace(/<\/t[dh]>/gi, "\t")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&quot;/gi, '"')
    .replace(/&#8377;|&#x20b9;/gi, "₹")
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n\s*/g, "\n\n")
    .trim();
}

async function fetchReceived(emailId: string) {
  const res = await fetch(`https://api.resend.com/emails/receiving/${encodeURIComponent(emailId)}`, {
    headers: { Authorization: `Bearer ${apiKey()}` },
    signal: AbortSignal.timeout(15000),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Resend answered ${res.status}: ${(await res.text().catch(() => "")).slice(0, 200)}`);
  return (await res.json()) as { id: string; from: string; to: string[]; subject: string | null; text: string | null; html: string | null };
}

// Gmail auto-forward chalu karte waqt Gmail ek confirmation email bhejta hai — owner ko link/code dikhana hai
const isForwardConfirm = (from: string, subject: string) => /forwarding-noreply@google\.com/i.test(from) || /forwarding confirmation/i.test(subject);

export interface ParsedOtaBooking {
  kind: "NEW" | "CANCEL";
  otaBookingId: string;
  guestName: string;
  guestPhone: string | null;
  roomName: string;
  rooms: number;
  checkIn: string; // YYYY-MM-DD
  checkOut: string;
  amount: number | null;
}

// MMT / Goibibo email samajhna — asli email ke sample aane tak kuch nahi pehchanta (sab review mein)
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function parseOtaEmail(_subject: string, _text: string): ParsedOtaBooking | null {
  return null;
}

// Webhook se — email lo, sahi hotel ka inbox dhoondo, save karo, owner ko batao
export async function receiveInboundEmail(emailId: string, to: string[]) {
  const tokens = to
    .map((a) => a.toLowerCase().match(/mmt-([a-z0-9_-]+)@/)?.[1])
    .filter((t): t is string => !!t);
  if (!tokens.length) return { ok: false, reason: "no inbox address" };
  const inbox = await db.otaEmailInbox.findFirst({ where: { token: { in: tokens } } });
  if (!inbox) return { ok: false, reason: "unknown inbox" };
  // Hotel band hai (owner ne account delete maanga) — naye guest ka data save nahi karte
  const open = await db.restaurant.findUnique({ where: { id: inbox.restaurantId }, select: { isActive: true } });
  if (!open?.isActive) return { ok: false, reason: "hotel closed" };
  if (await db.otaEmail.findUnique({ where: { resendId: emailId }, select: { id: true } })) return { ok: true, reason: "duplicate" };

  const mail = await fetchReceived(emailId);
  const subject = (mail.subject ?? "(no subject)").slice(0, 300);
  const text = (mail.text?.trim() || htmlToText(mail.html ?? "")).slice(0, 100_000);
  const confirm = isForwardConfirm(mail.from, subject);
  const parsed = confirm ? null : parseOtaEmail(subject, text);

  try {
    await db.otaEmail.create({
      data: {
        restaurantId: inbox.restaurantId,
        outletId: inbox.outletId,
        resendId: emailId,
        fromAddress: mail.from.slice(0, 300),
        subject,
        text,
        status: confirm ? "FORWARD_CONFIRM" : "NEEDS_REVIEW",
        parsed: parsed ? { ...parsed } : undefined,
      },
    });
  } catch {
    // Resend ne ek hi webhook do baar bheja — pehla save ho chuka
    return { ok: true, reason: "duplicate" };
  }

  await notifyHotel(
    inbox.restaurantId,
    confirm
      ? { title: "Gmail forwarding: confirm it", body: "Open OTA calendar sync and click the Gmail confirmation link to start forwarding MakeMyTrip emails.", url: "/hotel/dashboard/channels", tag: "ota-email-confirm" }
      : { title: "New MakeMyTrip / Goibibo email", body: `${subject}. Check it and add the booking if needed.`, url: "/hotel/dashboard/channels", tag: `ota-email-${emailId}` },
    "rooms",
    inbox.outletId
  ).catch(() => {});
  return { ok: true, reason: confirm ? "forward confirm" : "saved" };
}
