import { NextResponse } from "next/server";
import { rateLimit, clientIp } from "@/lib/rate-limit";
import { checkSignupDetails } from "@/lib/signup-checks";
import { emailConfigured } from "@/lib/email";
import { emailSignupCode, isMailSettingError, newSignupCode, noteMailSettingBroken, signupCodeOn } from "@/lib/signup-code";

// POST — sign-up ka pehla kadam: saari details jaancho, phir email pe 6 ank ka code bhejo.
// Account yahan nahi banta — /api/auth/register code ke saath banata hai.
export async function POST(request: Request) {
  try {
    // Jaanch (database + DNS) pe hi bots na tootein — ek network se ghante mein 40 tak
    if (!(await rateLimit(`signup-check:ip:${clientIp(request)}`, 40, 60 * 60_000))) {
      return NextResponse.json(
        { success: false, error: "Too many sign-ups from this network. Please try again later." },
        { status: 429 }
      );
    }
    const checked = await checkSignupDetails(await request.json().catch(() => null));
    if (!checked.ok) return NextResponse.json({ success: false, error: checked.error }, { status: checked.status });
    const { email, name } = checked.data;

    // Email bhejne ki setting nahi / kharab — pehle jaisa seedha account (page khud register bulata hai)
    if (!(await signupCodeOn())) return NextResponse.json({ success: true, data: { skip: true } });

    if (
      !(await rateLimit(`signup-code:ip:${clientIp(request)}`, 10, 60 * 60_000)) ||
      !(await rateLimit(`signup-code:email:${email}`, 5, 60 * 60_000))
    ) {
      return NextResponse.json(
        { success: false, error: "Too many codes asked for. Please try again after some time." },
        { status: 429 }
      );
    }

    const { code, token } = newSignupCode(email);
    const sent = await emailSignupCode(email, name, code);
    // Laptop pe (setting nahi) code terminal mein chhap jaata hai — wahan "na bheja" galti nahi
    if (!sent.sent && emailConfigured()) {
      // Resend bola setting hi galat hai — 15 minute bina code ke (sign-up na ruke); Vercel logs mein saaf likha rahe
      if (isMailSettingError(sent)) {
        console.error(`Sign-up code email failed because of the email setting (${sent.error}). Sign-up works without a code for 15 minutes. Fix RESEND_API_KEY / EMAIL_FROM.`);
        await noteMailSettingBroken();
        return NextResponse.json({ success: true, data: { skip: true } });
      }
      return NextResponse.json(
        { success: false, error: "We could not send the code right now. Please try again in a minute." },
        { status: 502 }
      );
    }

    return NextResponse.json({ success: true, data: { token, email } });
  } catch (error) {
    console.error("Sign-up code error:", error);
    return NextResponse.json({ success: false, error: "Something went wrong. Please try again." }, { status: 500 });
  }
}
