import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { jsonError } from "@/lib/api";
import { clientIp, rateCount, rateLimit } from "@/lib/rate-limit";
import { cleanPhone, dateKey, dayDate } from "@/lib/gym";
import { checkIn } from "@/lib/gym-checkin";
import { gymByCounterToken, gymBySlug, publicGym } from "@/lib/gym-public";

// Counter QR (t = counter token) aur join page (slug) — bina login.
// login: mobile + PIN / janam tareekh → member ka personal link. checkin: wahi + hazri.
// review: stars (4-5 → Google, 1-3 → sirf owner). join: naya banda / free trial → Inquiry.

async function findGym(t?: string | null, slug?: string | null) {
  if (t) return gymByCounterToken(t);
  if (slug) return gymBySlug(slug);
  return null;
}

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const gym = await findGym(url.searchParams.get("t"), url.searchParams.get("slug"));
    if (!gym) return jsonError("This QR is not valid any more. Please ask the gym.", 404);
    // Plans — join page aur counter QR dono pe (naya banda plan chun ke request bheje)
    const plans = await db.gymPlan.findMany({
      where: { restaurantId: gym.id, outletId: gym.outletId, isActive: true },
      orderBy: [{ sortOrder: "asc" }, { durationDays: "asc" }],
      select: { id: true, name: true, category: true, durationDays: true, price: true, admissionFee: true, ptSessions: true },
    });
    return NextResponse.json({ success: true, data: { gym: publicGym(gym), plans } });
  } catch (error) {
    console.error("Gym counter GET error:", error);
    return jsonError("Something went wrong", 500);
  }
}

const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("login"), t: z.string(), phone: z.string().max(20), secret: z.string().max(20) }),
  z.object({ action: z.literal("checkin"), t: z.string(), phone: z.string().max(20), secret: z.string().max(20) }),
  z.object({ action: z.literal("review"), t: z.string().optional(), slug: z.string().optional(), rating: z.number().int().min(1).max(5), comment: z.string().max(1000).optional(), name: z.string().max(80).optional() }),
  z.object({
    action: z.literal("join"), t: z.string().optional(), slug: z.string().optional(), name: z.string().trim().min(1).max(80), phone: z.string().max(20),
    interest: z.string().max(100).optional(), trialDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), ref: z.string().max(20).optional(),
  }),
]);

// PIN (4 ank) ya janam tareekh (2001-08-15 / 15-08-2001 / 15082001)
function secretMatches(secret: string, m: { pin: string; dob: Date | null }) {
  const s = secret.trim();
  if (/^\d{4}$/.test(s)) return s === m.pin;
  const dob = dateKey(m.dob);
  if (!dob) return false;
  const digits = s.replace(/\D/g, "");
  const [y, mo, d] = dob.split("-");
  return digits === `${y}${mo}${d}` || digits === `${d}${mo}${y}`;
}

export async function POST(request: Request) {
  try {
    const parsed = schema.safeParse(await request.json());
    if (!parsed.success) return jsonError("Please check what you entered", 400);
    const b = parsed.data;
    const ip = clientIp(request);
    if (!(await rateLimit(`gym-counter:${ip}`, 30, 10 * 60_000))) return jsonError("Too many tries. Please wait a few minutes.", 429);

    const gym = await findGym("t" in b ? b.t : null, "slug" in b ? b.slug : null);
    if (!gym) return jsonError("This QR is not valid any more. Please ask the gym.", 404);

    if (b.action === "login" || b.action === "checkin") {
      const phone = cleanPhone(b.phone);
      if (!(await rateLimit(`gym-login:${gym.id}:${phone}`, 8, 10 * 60_000))) return jsonError("Too many wrong tries. Please wait 10 minutes or ask the desk.", 429);
      // 4 ank ka PIN = 10,000 hi — din mein 20 galat ke baad us number pe aage koshish nahi (warna kuch din mein PIN toot jaata)
      if ((await rateCount(`gym-pinfail:${gym.id}:${phone}`, 24 * 60 * 60_000)) >= 20) return jsonError("Too many wrong tries today. Please ask the desk for your PIN.", 429);
      // Ek phone pe do member (ghar ke log) ho sakte hain — jiska PIN / DOB mile
      const members = await db.gymMember.findMany({
        where: { restaurantId: gym.id, phone, leftAt: null },
        select: { id: true, pin: true, dob: true, portalToken: true },
      });
      const m = members.find((x) => secretMatches(b.secret, x));
      if (!m) {
        await rateLimit(`gym-pinfail:${gym.id}:${phone}`, 20, 24 * 60 * 60_000);
        // Ek hi sandesh — warna isse pata chal jaata ki ye number is gym ka member hai ya nahi
        return jsonError("Mobile number or PIN / birth date does not match. Ask the desk, or join below.", 404);
      }
      if (b.action === "checkin") {
        if (!gym.qrCheckIn) return jsonError("QR check-in is off. Please check in at the desk.", 400);
        const r = await checkIn(m.id, "QR", gym.allowExpiredEntry);
        return NextResponse.json({ success: true, data: { portalToken: m.portalToken, checkin: r } });
      }
      return NextResponse.json({ success: true, data: { portalToken: m.portalToken } });
    }

    if (b.action === "review") {
      await db.gymReview.create({
        data: { restaurantId: gym.id, outletId: gym.outletId, rating: b.rating, comment: b.comment || null, name: b.name || null },
      });
      return NextResponse.json({ success: true, data: { googleReviewUrl: b.rating >= 4 ? gym.googleReviewUrl : null } });
    }

    // join — naya banda
    const phone = cleanPhone(b.phone);
    if (phone.length !== 10) return jsonError("Please enter a 10 digit mobile number", 400);
    if (!(await rateLimit(`gym-join:${ip}`, 5, 60 * 60_000))) return jsonError("Already received. The gym will call you soon.", 429);
    const existing = await db.gymInquiry.findFirst({ where: { restaurantId: gym.id, phone, status: { in: ["HOT", "WARM", "COLD"] } }, select: { id: true } });
    const notes = b.ref ? `Referred by member #${b.ref}` : null;
    const data = {
      interest: b.interest || null,
      trialDate: b.trialDate ? dayDate(b.trialDate) : null,
      status: "HOT",
      // Trial ke din subah follow-up, warna aaj hi
      followUpAt: b.trialDate ? new Date(`${b.trialDate}T09:00:00+05:30`) : new Date(),
    };
    if (existing) {
      await db.gymInquiry.update({ where: { id: existing.id }, data });
    } else {
      await db.gymInquiry.create({
        data: {
          ...data, restaurantId: gym.id, outletId: gym.outletId, name: b.name, phone, notes,
          source: b.ref ? "REFERRAL" : "t" in b && b.t ? "QR" : "ONLINE",
        },
      });
    }
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Gym counter POST error:", error);
    return jsonError("Something went wrong", 500);
  }
}
