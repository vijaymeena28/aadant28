import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { rateLimit, clientIp } from "@/lib/rate-limit";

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
    const { name, email, password, phone } = parsed.data;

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

    // Create user
    const user = await db.user.create({
      data: {
        name,
        email,
        password: hashedPassword,
        phone: phone || null,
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

    return NextResponse.json({
      success: true,
      data: {
        id: user.id,
        name: user.name,
        email: user.email,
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