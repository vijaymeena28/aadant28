import { NextResponse } from "next/server";
import { rateLimit, clientIp } from "@/lib/rate-limit";
import { checkSignupDetails } from "@/lib/signup-checks";
import { emailConfigured } from "@/lib/email";
import { emailSignupCode, newSignupCode, signupCodeOn } from "@/lib/signup-code";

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

    // Email bhejne ki setting nahi — pehle jaisa seedha account (page khud register bulata hai)
    if (!signupCodeOn()) return NextResponse.json({ success: true, data: { skip: true } });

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
