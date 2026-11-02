import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { rateLimit, clientIp } from "@/lib/rate-limit";
import { redeemTrialCode } from "@/lib/trial";
import { PRODUCT } from "@/lib/product";
import { cookies } from "next/headers";
import { SOURCE_COOKIE, parseAdSource } from "@/lib/meta-pixel";

const schema = z.object({
  name: z.string().trim().min(2, "Please enter your name").max(80),
  email: z.string().trim().toLowerCase().email("Please enter a valid email").max(200),
  password: z.string().min(8, "Password must be at least 8 characters").max(100),
  // "98765 43210" / "+91-98765-43210" bhi chale — spaces/dash hata ke check
  phone: z
    .string()
    .transform((v) => v.replace(/[\s-]/g, ""))
    .refine((v) => v === "" || /^(\+91)?[6-9]\d{9}$/.test(v), "Please enter a valid 10-digit mobile number")
    .optional(),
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
    const { name, email, password, phone, trialCode } = parsed.data;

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
        phone: phone || null,
        // Kis app se aaya — admin "New Signups" mein dikhta hai
        signupProduct: PRODUCT,
        signupSource: ad.source,
        signupCampaign: ad.campaign,
      },
    });

    // Auto-login after register — session mein save karo
    const session = await getSession();
    session.userId = user.id;
    session.email = user.email;
    session.name = user.name;
    session.isSaasAdmin = user.isSaasAdmin;
    session.sessionVersion = user.sessionVersion;
    // Naye user ka koi restaurant nahi — pichhle login ka data hatao
    delete session.restaurantId;
    delete session.restaurantName;
    delete session.role;
    await session.save();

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