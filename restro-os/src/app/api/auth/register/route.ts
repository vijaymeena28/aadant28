import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { rateLimit, clientIp } from "@/lib/rate-limit";
import { redeemTrialCode } from "@/lib/trial";
import { PRODUCT } from "@/lib/product";
import { cookies } from "next/headers";
import { SOURCE_COOKIE, parseAdSource } from "@/lib/meta-pixel";
import { DEFAULT_COUNTRY, cleanPhone } from "@/lib/phone-countries";

const schema = z.object({
  name: z.string().trim().min(2, "Please enter your name").max(80),
  email: z.string().trim().toLowerCase().email("Please enter a valid email").max(200),
  password: z.string().min(8, "Password must be at least 8 characters").max(100),
  // Phone zaroori hai (email ki tarah). Desh ke hisaab se check neeche cleanPhone mein —
  // "98765 43210" / "+91-98765-43210" / Nepal "98XXXXXXXX" sab chalte hain
  phone: z
    .string()
    .optional()
    .transform((v) => (v ?? "").trim())
    .refine((v) => v !== "", "Please enter your mobile number"),
  // Mobile kis desh ka (ISO jaise "IN", "NP") — purana form bheje bina toh India
  country: z.string().trim().max(2).optional(),
  // Admin ka diya trial code (optional) — account bante hi trial lag jaata hai
  trialCode: z.string().trim().max(40).optional(),
});

export async function POST(request: Request) {
  try {
    if (!(await rateLimit(`register:ip:${clientIp(request)}`, 10, 60 * 60_000))) {
      return NextResponse.json(
        { success: false, error: "Too many sign-ups from this network. Please try again later." },
        { status: 429 }
      );
    }

    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: parsed.error.issues[0]?.message || "Invalid details" },
        { status: 400 }
      );
    }
    const { name, email, password, trialCode } = parsed.data;
    // India = 10 ank (pehle jaisa), doosra desh = "+977..." (code ke saath)
    const checked = cleanPhone(parsed.data.country || DEFAULT_COUNTRY, parsed.data.phone);
    if ("error" in checked) {
      return NextResponse.json({ success: false, error: checked.error }, { status: 400 });
    }
    const phone = checked.phone;

    // Check if email already exists
    const existingUser = await db.user.findUnique({
      where: { email },
    });

    if (existingUser) {
      return NextResponse.json(
        { success: false, error: "An account with this email already exists. Please log in." },
        { status: 409 }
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