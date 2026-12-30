import { NextResponse } from "next/server";
import { PRODUCT } from "@/lib/product";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { rateLimit, clientIp, loginLocked, noteLoginFail } from "@/lib/rate-limit";
import { loginIsShared } from "@/lib/sales";
import { teamLoginIsShared } from "@/lib/team";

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

    // Bots: ek IP se 15 min mein 20 koshish. Galat password: isi email pe isi IP se 8 / sab IP se 50 —
    // sahi password ginti mein nahi aata, isliye koi aur galat password daal ke asli owner ko bahar nahi rakh sakta
    const ip = clientIp(request);
    if (!(await rateLimit(`login:ip:${ip}`, 20, 15 * 60_000)) || (await loginLocked(email, ip))) {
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
      await noteLoginFail(email, ip);
      return NextResponse.json(
        { success: false, error: "Invalid email or password" },
        { status: 401 }
      );
    }

    // Check password
    const isValidPassword = await bcrypt.compare(password, user.password);

    if (!isValidPassword) {
      await noteLoginFail(email, ip);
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
    // Naya login — pichhla admin code yahan nahi chalega
    delete session.adminOk;
    // Demo khula tha toh ab nahi
    delete session.demo;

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
    // hasSales = sales panel hai (business bhi ho sakta hai) — Sales login page isi se Sales page pe bhejta hai.
    // isSales = sirf sales ka login (koi business / sign-up nahi) — aam login page bhi Sales page pe bhejta hai.
    const hasSales = !!(await db.salesAgent.findFirst({ where: { userId: user.id, isActive: true }, select: { id: true } }));
    const isSales = hasSales && user.restaurantUsers.length === 0 && !(await loginIsShared(user.id));

    // Sirf AADANT28 team ka login (developer, editor...) — koi business nahi, Team page pe bhejna
    const isTeam =
      !hasSales &&
      user.restaurantUsers.length === 0 &&
      !!(await db.teamMember.findFirst({ where: { userId: user.id, isActive: true }, select: { id: true } }).catch(() => null)) &&
      !(await teamLoginIsShared(user.id));

    return NextResponse.json({
      success: true,
      data: {
        id: user.id,
        name: user.name,
        email: user.email,
        hasRestaurant: user.restaurantUsers.length > 0,
        isAdmin: user.isSaasAdmin,
        isSales,
        isTeam,
        hasSales,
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