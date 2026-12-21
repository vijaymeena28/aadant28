import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { db } from "@/lib/db";
import { jsonError } from "@/lib/api";
import { rateLimit, clientIp } from "@/lib/rate-limit";
import { inviteProblem } from "@/lib/sales";
import { checkJoinForm, findInvite } from "@/lib/sales-join";
import { getSalesTerms } from "@/lib/sales-terms";
import { isPartnerType, partnerLabel } from "@/lib/sales-types";
import { checkSignupCode, signupCodeOn } from "@/lib/signup-code";

type Params = { params: Promise<{ token: string }> };

// Join link khula — kiske liye hai (naam, mobile, type) aur terms. Galat / purana link = saaf message.
export async function GET(request: Request, { params }: Params) {
  try {
    if (!(await rateLimit(`sales-join:ip:${clientIp(request)}`, 60, 60 * 60_000))) return jsonError("Too many tries. Please try again later.", 429);
    const invite = await findInvite((await params).token);
    const problem = inviteProblem(invite);
    if (!invite || problem) return jsonError(problem || "This link is not valid.", 410);
    const type = isPartnerType(invite.type) ? invite.type : "SALES_PARTNER";
    const terms = (await getSalesTerms())[type];
    return NextResponse.json({
      success: true,
      data: { name: invite.name, phone: invite.phone, type, typeLabel: partnerLabel(type), expiresAt: invite.expiresAt, terms },
    });
  } catch (error) {
    console.error("Sales join link load failed:", error);
    return jsonError("Something went wrong. Please try again.", 500);
  }
}

// Form bheja — account yahan nahi banta. Request AADANT28 admin ke paas jaati hai; Accept pe account + code.
export async function POST(request: Request, { params }: Params) {
  try {
    if (!(await rateLimit(`sales-join-send:ip:${clientIp(request)}`, 10, 60 * 60_000))) return jsonError("Too many tries. Please try again later.", 429);
    const checked = await checkJoinForm((await params).token, await request.json().catch(() => null), clientIp(request));
    if (!checked.ok) return jsonError(checked.error, checked.status);
    const { invite, data, city, existing } = checked;

    // Email pe bheja code — sahi ho tabhi (email usi ka hai)
    if (await signupCodeOn()) {
      if (!data.code || !data.verifyToken) return jsonError("Please enter the code we sent to your email.", 400);
      const wrong = await checkSignupCode(data.email, data.code, data.verifyToken);
      if (wrong) return jsonError(wrong, 400);
    }

    const type = isPartnerType(invite.type) ? invite.type : "SALES_PARTNER";
    const terms = (await getSalesTerms())[type];
    const now = new Date();
    // Link ek hi baar — do baar dabe ya is beech band / purana ho jaaye toh doosra yahin ruk jaaye
    const { count } = await db.salesInvite.updateMany({
      where: { id: invite.id, status: "SENT", expiresAt: { gt: now } },
      data: {
        status: "SUBMITTED",
        email: data.email,
        // Pehle se bana account (business) — password wahi rehta hai, yahan kuch nahi rakhte (null = "usi account mein jodo")
        passwordHash: existing ? null : await bcrypt.hash(data.password, 12),
        city: city || null,
        address: data.address || null,
        pan: data.pan || null,
        bankName: data.bankName || null,
        bankAccount: data.bankAccount || null,
        bankIfsc: data.bankIfsc || null,
        upiId: data.upiId || null,
        // Kaun si terms maani — baad mein terms badlein toh bhi saboot rahe
        termsAgreed: JSON.stringify(terms),
        termsAgreedAt: now,
        submittedAt: now,
      },
    });
    if (!count) return jsonError(inviteProblem(await findInvite((await params).token)) || "This link is not valid.", 410);
    return NextResponse.json({ success: true, data: { name: invite.name, email: data.email, existing } });
  } catch (error) {
    console.error("Sales join form failed:", error);
    return jsonError("Something went wrong. Please try again.", 500);
  }
}
