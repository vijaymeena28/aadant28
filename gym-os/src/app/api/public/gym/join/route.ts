import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { jsonError } from "@/lib/api";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { cleanPhone, dayDate, newToken, num } from "@/lib/gym";
import { photoField } from "@/lib/gym-schemas";
import { gymByCounterToken, gymBySlug, gymInfo } from "@/lib/gym-public";
import { notifyRestaurant } from "@/lib/push";
import { deletePhotos, PhotoError, resolvePhoto } from "@/lib/photo-store";

// Naya banda QR / join page se membership ki request bhejta hai (details + plan + UPI ka UTR).
// Owner Members → Join requests mein Accept kare toh member banta hai. ?r=<token> = bande ka status page.

export async function GET(request: Request) {
  try {
    const token = new URL(request.url).searchParams.get("r") || "";
    const r = token ? await db.gymJoinRequest.findUnique({ where: { token } }) : null;
    if (!r) return jsonError("This link is not valid", 404);
    const gym = await gymInfo(r.restaurantId);
    const member = r.memberId
      ? await db.gymMember.findUnique({ where: { id: r.memberId }, select: { memberNo: true, pin: true, portalToken: true } })
      : null;
    return NextResponse.json({
      success: true,
      data: {
        status: r.status,
        reason: r.reason,
        name: r.name,
        planName: r.planName,
        amount: num(r.amount),
        payMethod: r.payMethod,
        utr: r.utr,
        createdAt: r.createdAt,
        gym: gym ? { name: gym.name, logo: gym.logo, phone: gym.phone, whatsappNumber: gym.whatsappNumber, timings: gym.timings } : null,
        member: member && r.status === "ACCEPTED" ? member : null,
      },
    });
  } catch (error) {
    console.error("Gym join status error:", error);
    return jsonError("Something went wrong", 500);
  }
}

const opt = (n: number) => z.string().trim().max(n).optional().or(z.literal(""));
const schema = z.object({
  t: z.string().optional(),
  // Pehle bheji request ka token (isi phone/device ka) — pending request sirf isi se badalti hai
  r: z.string().max(64).optional(),
  slug: z.string().optional(),
  ref: z.string().max(20).optional(),
  name: z.string().trim().min(2, "Please enter your name").max(80),
  phone: z.string().max(20),
  email: z.string().trim().email("Please check the email").max(120).optional().or(z.literal("")),
  gender: opt(10),
  dob: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal("")),
  address: opt(300),
  emergencyPhone: opt(15),
  medicalNotes: opt(300),
  interest: opt(100),
  photo: photoField,
  planId: z.string().optional(),
  payMethod: z.enum(["UPI", "DESK"]),
  utr: opt(40),
});

export async function POST(request: Request) {
  try {
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError(parsed.error.issues[0]?.message || "Please check what you entered", 400);
    const b = parsed.data;
    const ip = clientIp(request);
    if (!(await rateLimit(`gym-joinreq:${ip}`, 6, 60 * 60_000))) return jsonError("Too many requests. Please wait or ask the desk.", 429);

    const gym = b.t ? await gymByCounterToken(b.t) : b.slug ? await gymBySlug(b.slug) : null;
    if (!gym) return jsonError("This QR is not valid any more. Please ask the gym.", 404);
    const phone = cleanPhone(b.phone);
    if (phone.length !== 10) return jsonError("Please enter a 10 digit mobile number", 400);

    // Pehle se member — naya na bane, renew karna hai
    const already = await db.gymMember.findFirst({ where: { restaurantId: gym.id, phone, leftAt: null }, select: { id: true } });
    if (already) return jsonError("You are already a member here. Use \"Member login\" on the gym QR to renew.", 400);

    let plan = null;
    if (b.planId) {
      plan = await db.gymPlan.findFirst({ where: { id: b.planId, restaurantId: gym.id, outletId: gym.outletId, isActive: true } });
      if (!plan) return jsonError("This plan is not available. Please choose again.", 400);
    }
    const amount = plan ? num(plan.price) + num(plan.admissionFee) : 0;
    const paidUpi = b.payMethod === "UPI" && amount > 0;

    // Isi mobile ki request pehle se pending — wahi badlo (do baar bheja / galti sudhaari)
    const open = await db.gymJoinRequest.findFirst({ where: { restaurantId: gym.id, phone, status: "PENDING" }, select: { id: true, token: true, photo: true } });
    // Sirf wahi device badle jisne bheji thi (uske paas token hai). Warna koi bhi kisi ka mobile daal ke uski request
    // badal leta aur token le leta — Accept hone ke baad usi se member ka PIN aur portal link dikh jaata.
    if (open && b.r !== open.token) {
      return jsonError("A join request with this mobile number is already waiting at the gym. Please contact the gym if something needs to change.", 409);
    }
    // Photo Blob pe; nayi bheji toh purani hatao, na bheji toh purani rehne do
    const photo = b.photo ? await resolvePhoto(b.photo, gym.id, "join", open?.photo) : { value: open?.photo ?? null, remove: [] as string[] };

    const data = {
      name: b.name,
      phone,
      email: b.email || null,
      gender: b.gender || null,
      dob: b.dob ? dayDate(b.dob) : null,
      address: b.address || null,
      emergencyPhone: b.emergencyPhone ? cleanPhone(b.emergencyPhone).slice(0, 15) : null,
      medicalNotes: b.medicalNotes || null,
      interest: b.interest || null,
      photo: photo.value ?? null,
      planId: plan?.id ?? null,
      planName: plan?.name ?? null,
      amount,
      payMethod: paidUpi ? "UPI" : "DESK",
      utr: paidUpi ? b.utr || null : null,
      ref: b.ref || null,
      source: b.ref ? "REFERRAL" : b.t ? "QR" : "ONLINE",
    };

    const saved = open
      ? await db.gymJoinRequest.update({ where: { id: open.id }, data, select: { token: true } })
      : await db.gymJoinRequest.create({ data: { ...data, restaurantId: gym.id, outletId: gym.outletId, token: newToken() }, select: { token: true } });

    notifyRestaurant(
      gym.id,
      {
        title: "New join request",
        body: `${b.name} wants to join${plan ? ` — ${plan.name}` : ""}${paidUpi ? ` · paid ₹${Math.round(amount)} by UPI` : ""}`,
        url: "/gym/dashboard/members/requests",
      },
      "members",
      gym.outletId
    ).catch(() => {});
    await deletePhotos(photo.remove);
    return NextResponse.json({ success: true, data: { token: saved.token } });
  } catch (error) {
    if (error instanceof PhotoError) return jsonError(error.message, 400);
    console.error("Gym join request error:", error);
    return jsonError("Something went wrong", 500);
  }
}
