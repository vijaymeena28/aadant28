import { NextResponse } from "next/server";
import { PRODUCT } from "@/lib/product";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { rateLimit, clientIp } from "@/lib/rate-limit";

const schema = z.object({
  email: z.string().trim().toLowerCase().min(1).max(200),
  password: z.string().min(1).max(200),
});

export async function POST(request: Request) {
  try {
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: "Please enter your email and password" },
        { status: 400 }
      );
    }
    const { email, password } = parsed.data;

    // Password guess karne wale bots rokne ke liye — per IP aur per email
    if (
      !(await rateLimit(`login:ip:${clientIp(request)}`, 20, 15 * 60_000)) ||
      !(await rateLimit(`login:${email}`, 8, 15 * 60_000))
    ) {
      return NextResponse.json(
        { success: false, error: "Too many login attempts. Please wait 15 minutes and try again." },
        { status: 429 }
      );
    }

    // Find user
    const user = await db.user.findUnique({
      where: { email },
      include: {
        // Sirf isi product (restaurant / hotel) ka business — ek hi account dono mein ho sakta hai
        restaurantUsers: {
          include: { restaurant: true },
          where: { isActive: true, restaurant: { businessType: PRODUCT } },
        },
      },
    });

    if (!user) {
      return NextResponse.json(
        { success: false, error: "Invalid email or password" },
        { status: 401 }
      );
    }

    // Check password
    const isValidPassword = await bcrypt.compare(password, user.password);

    if (!isValidPassword) {
      return NextResponse.json(
        { success: false, error: "Invalid email or password" },
        { status: 401 }
      );
    }

    if (!user.isActive) {
      return NextResponse.json(
        { success: false, error: "Your account has been suspended. Please contact support." },
        { status: 403 }
      );
    }

    // Create session
    const session = await getSession();
    session.userId = user.id;
    session.email = user.email;
    session.name = user.name;
    session.isSaasAdmin = user.isSaasAdmin;
    session.sessionVersion = user.sessionVersion;

    // Agar user kisi restaurant se linked hai
    if (user.restaurantUsers.length > 0) {
      const ru = user.restaurantUsers[0];
      session.restaurantId = ru.restaurant.id;
      session.restaurantName = ru.restaurant.name;
      session.role = ru.role;
    } else {
      // Pichhle user ka restaurant session mein na reh jaaye
      delete session.restaurantId;
      delete session.restaurantName;
      delete session.role;
    }

    await session.save();

    // AADANT28 sales team ka member — login page usse Sales page pe bhejta hai
    const isSales =
      user.restaurantUsers.length === 0 &&
      !!(await db.salesAgent.findFirst({ where: { userId: user.id, isActive: true }, select: { id: true } }));

    return NextResponse.json({
      success: true,
      data: {
        id: user.id,
        name: user.name,
        email: user.email,
        hasRestaurant: user.restaurantUsers.length > 0,
        isAdmin: user.isSaasAdmin,
        isSales,
      },
    });
  } catch (error) {
    console.error("Login error:", error);
    return NextResponse.json(
      { success: false, error: "Something went wrong. Please try again." },
      { status: 500 }
    );
  }
}