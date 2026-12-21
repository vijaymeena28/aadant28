import { NextResponse } from "next/server";
import { jsonError } from "@/lib/api";
import { emailConfigured } from "@/lib/email";
import { rateLimit, clientIp } from "@/lib/rate-limit";
import { checkJoinForm } from "@/lib/sales-join";
import { emailSignupCode, isMailSettingError, newSignupCode, noteMailSettingBroken, signupCodeOn } from "@/lib/signup-code";

type Params = { params: Promise<{ token: string }> };

// Join form ka pehla kadam: saari details jaancho, phir email pe 6 ank ka code bhejo (sign-up wala hi code).
export async function POST(request: Request, { params }: Params) {
  try {
    const ip = clientIp(request);
    if (!(await rateLimit(`sales-join-check:ip:${ip}`, 30, 60 * 60_000))) return jsonError("Too many tries. Please try again later.", 429);
    const checked = await checkJoinForm((await params).token, await request.json().catch(() => null), ip);
    if (!checked.ok) return jsonError(checked.error, checked.status);
    const { invite, data } = checked;

    // Email bhejne ki setting nahi / kharab — bina code ke (request phir bhi admin ke Accept pe hi banti hai)
    if (!(await signupCodeOn())) return NextResponse.json({ success: true, data: { skip: true } });

    if (!(await rateLimit(`signup-code:ip:${ip}`, 10, 60 * 60_000)) || !(await rateLimit(`signup-code:email:${data.email}`, 5, 60 * 60_000))) {
      return jsonError("Too many codes asked for. Please try again after some time.", 429);
    }

    const { code, token } = newSignupCode(data.email);
    const sent = await emailSignupCode(data.email, invite.name, code);
    if (!sent.sent && emailConfigured()) {
      if (isMailSettingError(sent)) {
        console.error(`Sales join code email failed because of the email setting (${sent.error}). Fix RESEND_API_KEY / EMAIL_FROM.`);
        await noteMailSettingBroken();
        return NextResponse.json({ success: true, data: { skip: true } });
      }
      return jsonError("We could not send the code right now. Please try again in a minute.", 502);
    }
    return NextResponse.json({ success: true, data: { token, email: data.email } });
  } catch (error) {
    console.error("Sales join code error:", error);
    return jsonError("Something went wrong. Please try again.", 500);
  }
}
