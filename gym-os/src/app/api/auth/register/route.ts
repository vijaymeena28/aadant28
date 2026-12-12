import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import bcrypt from "bcryptjs";
import { rateLimit, clientIp } from "@/lib/rate-limit";
import { redeemTrialCode } from "@/lib/trial";
import { PRODUCT } from "@/lib/product";
import { cookies } from "next/headers";
import { SOURCE_COOKIE, parseAdSource } from "@/lib/meta-pixel";
import { checkSignupDetails } from "@/lib/signup-checks";
import { checkSignupCode, signupCodeOn } from "@/lib/signup-code";
import { isFreeEmail } from "@/lib/subscription";
import { BUSINESS } from "@/lib/business";

export async function POST(request: Request) {
  try {
    if (!(await rateLimit(`register:ip:${clientIp(request)}`, 10, 60 * 60_000))) {
      return NextResponse.json(
        { success: false, error: "Too many sign-ups from this network. Please try again later." },
        { status: 429 }
      );
    }

    // Naam, email, number ki jaanch (nakli number, temporary email, galat domain) — "code bhejo" jaisi hi
    const checked = await checkSignupDetails(await request.json().catch(() => null));
    if (!checked.ok) {
      return NextResponse.json({ success: false, error: checked.error }, { status: checked.status });
    }
    const { name, email, password, phone, trialCode } = checked.data;

    // Email pe bheja code — sahi ho tabhi account (email asli hai, kisi aur ka nahi)
    if (await signupCodeOn()) {
      if (!checked.data.code || !checked.data.verifyToken) {
        return NextResponse.json(
          { success: false, error: "Please refresh this page and sign up again. We now send a code to your email." },
          { status: 400 }
        );
      }
      const wrong = await checkSignupCode(email, checked.data.code, checked.data.verifyToken);
      if (wrong) return NextResponse.json({ success: false, error: wrong }, { status: 400 });
    } else if (isFreeEmail(email)) {
      // Email code band ho (mail ki dikkat) toh free list wala email nahi banta — warna koi bhi us email se
      // account bana ke bina plan ke app chala leta. Code chalu hote hi wahi email ban jaata hai.
      return NextResponse.json(
        { success: false, error: "We could not verify this email right now. Please try again in a little while." },
        { status: 400 }
      );
    }

    // Hash password — plain text kabhi save nahi karte
    const hashedPassword = await bcrypt.hash(password, 12);

    // Ad se aaya toh kahan se (Meta / Google...) — website pe aate hi cookie mein rakha tha
    const ad = parseAdSource((await cookies()).get(SOURCE_COOKIE)?.value);

    // Create user
    const user = await db.user.create({
      data: {
        name,
        email,
        password: hashedPassword,
        phone,
        // Kis app se aaya — admin "New Signups" mein dikhta hai
        signupProduct: PRODUCT,
        signupSource: ad.source,
        signupCampaign: ad.campaign,
      },
    });

    // DPDP — marzi ka saboot: kab, kis policy version pe, kis network se (raat ki safai ye record nahi hatati)
    await db.auditLog
      .create({
        data: {
          userId: user.id,
          action: "SIGNUP_CONSENT",
          entity: "User",
          entityId: user.id,
          ipAddress: clientIp(request).slice(0, 64),
          details: { policiesUpdated: BUSINESS.policiesUpdated, app: PRODUCT },
        },
      })
      .catch((err) => console.error("Signup consent record error:", err));

    // Auto-login nahi — register ke baad login page pe "account ban gaya, ab login karo" dikhta hai

    // Trial code — fail ho toh bhi account ban chuka hai; owner Subscription page pe dobara try kar sakta hai
    let trial: { ok: boolean; days?: number; error?: string } | null = null;
    if (trialCode) {
      try {
        const r = await redeemTrialCode({ userId: user.id, code: trialCode });
        trial = r.ok ? { ok: true, days: r.days } : { ok: false, error: r.error };
      } catch (err) {
        console.error("Register trial code error:", err);
        trial = { ok: false, error: "Could not apply the trial code. Please try again on the Subscription page." };
      }
    }

    return NextResponse.json({
      success: true,
      data: {
        id: user.id,
        name: user.name,
        email: user.email,
        trial,
      },
    });
  } catch (error) {
    console.error("Register error:", error);
    return NextResponse.json(
      { success: false, error: "Something went wrong. Please try again." },
      { status: 500 }
    );
  }
}