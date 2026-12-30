import type { BusinessType } from "@prisma/client";
import { db } from "@/lib/db";
import { BUSINESS } from "@/lib/business";
import { SITE_URL } from "@/lib/site";
import { emailConfigured, sendEmail } from "@/lib/email";
import { getSeasonOffer, SEASON_OFFER, seasonOfferLive } from "@/lib/plan-pricing";

// Christmas + New Year offer ka email — saare registered owners ko (staff, admin, sales-only aur test account nahi).
// Resend free plan: din ke 100 email (chaaron apps ka ek account) aur 2 email / second — isliye roz thode-thode
// (SEASON_EMAIL_BATCH) jaate hain: Vercel cron /api/cron/season-email roz subah, ya admin → Settings ka button.
// Kisko ja chuka: site_settings mein user id ki list (naya table / column nahi) — ek aadmi ko kabhi do baar nahi.

export const SEASON_EMAIL_BATCH = 70;
const SENT_KEY = "season-email-2026:sent";
const LOCK_KEY = "season-email-2026:lock";
const GAP_MS = 600;

const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

// Button seedha us app ke Subscription page pe (login na ho toh pehle login khulta hai)
const SUBSCRIBE_PATH: Record<BusinessType, string> = {
  RESTAURANT: "/dashboard/subscribe",
  HOTEL: "/hotel/dashboard/subscribe",
  BILLIARD: "/billiard/dashboard/subscribe",
  GYM: "/gym/dashboard/subscribe",
};

export function seasonEmail(name: string, product: BusinessType | null) {
  const o = getSeasonOffer(SEASON_OFFER.startsAt)!;
  const first = name.trim().split(/\s+/)[0] || "there";
  const link = `${SITE_URL}${product ? SUBSCRIBE_PATH[product] : "/"}?utm_source=email&utm_campaign=xmas-newyear-2026`;
  const subject = `${o.percent}% off: one full year of AADANT28 for ${inr(o.price)} (till 2 Jan)`;
  const lines = [
    "For Restaurant, Hotel, Snooker / Billiard and Gym",
    "Every feature included, no setup fee",
    "No coupon code needed: the price is applied by itself on the Subscription page",
    "Only from 25 Dec to 2 Jan",
  ];
  const text = [
    `Namaste ${first},`,
    "",
    `Merry Christmas and Happy New Year from ${BUSINESS.brand}.`,
    `Christmas + New Year offer: the Yearly plan is ${inr(o.price)} instead of ${inr(o.listPrice)} (${o.percent}% off, you save ${inr(o.save)}). That is about ${inr(o.perMonth)} a month.`,
    "",
    ...lines.map((l) => `- ${l}`),
    "",
    `Get the offer: ${link}`,
    "",
    `Questions? Reply to this email or WhatsApp 90577 03502.`,
    "",
    `You are getting this email because you registered on ${BUSINESS.brand}. If you do not want offer emails, reply STOP.`,
    `${BUSINESS.brand} · ${BUSINESS.addressLines.join(", ")}`,
  ].join("\n");
  const html = `<div style="background:#EAF2FB;padding:20px 10px;font-family:Arial,Helvetica,sans-serif">
<div style="max-width:540px;margin:0 auto;background:#ffffff;border-radius:16px;overflow:hidden;color:#0B2545">
  <a href="${link}" style="display:block;text-decoration:none"><img src="${SITE_URL}/offers/christmas-new-year-2026.jpg" width="540" alt="Christmas + New Year offer: one full year of AADANT28 for ${inr(o.price)} instead of ${inr(o.listPrice)}, ${o.percent}% off, till 2 Jan" style="display:block;width:100%;max-width:540px;height:auto;border:0;background:#081A3C;color:#ffffff;font-size:18px" /></a>
  <div style="padding:24px 24px 8px">
    <p style="margin:0 0 14px;font-size:17px">Namaste ${esc(first)},</p>
    <p style="margin:0 0 14px;font-size:16px;line-height:1.55">Merry Christmas and Happy New Year from ${BUSINESS.brand}. For these days the <b>Yearly plan is ${inr(o.price)}</b> instead of <span style="text-decoration:line-through;color:#5B6B82">${inr(o.listPrice)}</span>.</p>
    <p style="margin:0 0 16px;font-size:16px;line-height:1.55"><b style="color:#0F7B47">${o.percent}% off, you save ${inr(o.save)}.</b> That is about ${inr(o.perMonth)} a month.</p>
    <table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 20px;font-size:15px;line-height:1.5">
      ${lines.map((l) => `<tr><td style="vertical-align:top;padding:3px 8px 3px 0;color:#0F7B47;font-weight:bold">✓</td><td style="padding:3px 0">${l}</td></tr>`).join("")}
    </table>
    <table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 auto 20px"><tr><td style="border-radius:12px;background:#FFB01F">
      <a href="${link}" style="display:inline-block;padding:15px 34px;font-size:18px;font-weight:bold;color:#3A2300;text-decoration:none">Get the offer →</a>
    </td></tr></table>
    <p style="margin:0 0 18px;font-size:14px;line-height:1.5;color:#5B6B82;text-align:center">Questions? Reply to this email or WhatsApp 90577 03502.</p>
  </div>
  <div style="padding:14px 24px 18px;border-top:1px solid #E3EDF7;font-size:12px;line-height:1.5;color:#5B6B82">
    You are getting this email because you registered on ${BUSINESS.brand}. If you do not want offer emails, reply STOP.<br />
    ${BUSINESS.brand} · ${BUSINESS.addressLines.join(", ")}
  </div>
</div></div>`;
  return { subject, html, text };
}

const testEmails = () =>
  (process.env.SUBSCRIPTION_FREE_EMAILS || "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);

// Kisko jaayega: chalu account, business ka owner ya abhi business banaya nahi (register karke chhod diya)
async function recipients() {
  const users = await db.user.findMany({
    where: {
      isActive: true,
      isSaasAdmin: false,
      // Demo account (".invalid") aur team ke login ko offer ka email nahi
      email: { notIn: testEmails(), not: { endsWith: ".invalid" } },
      teamMember: null,
      OR: [{ restaurantUsers: { some: { role: "OWNER" } } }, { restaurantUsers: { none: {} }, salesAgent: null }],
    },
    select: { id: true, email: true, name: true, signupProduct: true },
    orderBy: { createdAt: "desc" },
  });
  return users;
}

async function sentIds(): Promise<string[]> {
  const row = await db.siteSetting.findUnique({ where: { key: SENT_KEY } });
  try {
    const list = JSON.parse(row?.value || "[]");
    return Array.isArray(list) ? list.map(String) : [];
  } catch {
    return [];
  }
}

const saveSent = (ids: string[]) =>
  db.siteSetting.upsert({ where: { key: SENT_KEY }, create: { key: SENT_KEY, value: JSON.stringify(ids) }, update: { value: JSON.stringify(ids) } });

export async function seasonEmailStatus() {
  const [all, sent] = await Promise.all([recipients(), sentIds()]);
  const done = new Set(sent);
  return {
    total: all.length,
    sent: all.filter((u) => done.has(u.id)).length,
    left: all.filter((u) => !done.has(u.id)).length,
    live: seasonOfferLive(),
    configured: emailConfigured(),
    batch: SEASON_EMAIL_BATCH,
    startsAt: SEASON_OFFER.startsAt.toISOString(),
    endsAt: SEASON_OFFER.endsAt.toISOString(),
  };
}

// Agla batch — sirf offer ke dino mein. Cron aur admin button ek saath na chalein (lock, 3 minute).
export async function sendSeasonBatch(limit = SEASON_EMAIL_BATCH) {
  if (!seasonOfferLive()) return { ok: false as const, error: "The offer is not running today, so no email was sent." };
  if (!emailConfigured()) return { ok: false as const, error: "Email is not set up on the server." };

  const now = Date.now();
  const lock = await db.siteSetting.findUnique({ where: { key: LOCK_KEY } });
  if (lock && Number(lock.value) > now) return { ok: false as const, error: "A batch is being sent right now. Try again in 3 minutes." };
  const until = String(now + 3 * 60_000);
  await db.siteSetting.upsert({ where: { key: LOCK_KEY }, create: { key: LOCK_KEY, value: until }, update: { value: until } });

  let sent = 0;
  let failed = 0;
  let stopped: string | null = null;
  try {
    const done = await sentIds();
    const seen = new Set(done);
    const next = (await recipients()).filter((u) => !seen.has(u.id)).slice(0, Math.max(1, Math.min(limit, 90)));
    for (const u of next) {
      const mail = seasonEmail(u.name, u.signupProduct);
      const res = await sendEmail(u.email, mail.subject, mail.html, mail.text);
      if (res.sent) {
        sent++;
        done.push(u.id);
        // Har 10 pe likh do — beech mein ruk jaaye toh bhi kisi ko dobara na jaaye
        if (sent % 10 === 0) await saveSent(done);
      } else if (res.status === 429 || res.status === 401 || res.status === 403) {
        // Din ki limit ya key ki galti — aage bhejne ka fayda nahi
        stopped = res.error || "Resend stopped the sending.";
        break;
      } else {
        // Galat pata waghera — is aadmi ko chhod do (dobara koshish nahi), baaki chalte rahein
        failed++;
        done.push(u.id);
      }
      await new Promise((r) => setTimeout(r, GAP_MS));
    }
    await saveSent(done);
  } finally {
    await db.siteSetting.deleteMany({ where: { key: LOCK_KEY } });
  }
  const status = await seasonEmailStatus();
  return { ok: true as const, sent, failed, stopped, left: status.left, total: status.total };
}
