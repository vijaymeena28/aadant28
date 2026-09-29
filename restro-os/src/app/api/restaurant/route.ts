import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { requireAuth } from "@/lib/api";
import { userHasAccess } from "@/lib/subscription";

// GET — Apne restaurant ki info lo
export async function GET() {
  try {
    const session = await getSession();
    if (!session.userId) {
      return NextResponse.json(
        { success: false, error: "Not logged in" },
        { status: 401 }
      );
    }

    // User ke saare restaurants nikaalo
    const restaurantUsers = await db.restaurantUser.findMany({
      where: { userId: session.userId, isActive: true },
      include: {
        restaurant: {
          include: {
            outlets: true,
          },
        },
      },
    });

    const restaurants = restaurantUsers.map((ru) => ({
      ...ru.restaurant,
      role: ru.role,
    }));

    return NextResponse.json({ success: true, data: restaurants });
  } catch (error) {
    console.error("Get restaurant error:", error);
    return NextResponse.json(
      { success: false, error: "Something went wrong" },
      { status: 500 }
    );
  }
}

// POST — Naya restaurant banao
export async function POST(request: Request) {
  try {
    const session = await getSession();
    if (!session.userId) {
      return NextResponse.json(
        { success: false, error: "Not logged in" },
        { status: 401 }
      );
    }

    // Pehle plan, phir restaurant setup
    if (!(await userHasAccess(session.userId))) {
      return NextResponse.json(
        { success: false, error: "Please subscribe to a plan before setting up your restaurant." },
        { status: 402 }
      );
    }

    const body = await request.json();
    const { name, description, address, city, phone, email, gstNumber, googleReviewUrl } = body;

    if (!name || name.trim().length < 2) {
      return NextResponse.json(
        { success: false, error: "Please enter a restaurant name (minimum 2 characters)" },
        { status: 400 }
      );
    }

    // Slug banao — URL mein use hoga
    const baseSlug = name
      .toLowerCase()
      .trim()
      .replace(/[^\w\s-]/g, "")
      .replace(/[\s_]+/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "");

    // Check if slug already exists — unique hona chahiye
    let slug = baseSlug;
    let counter = 1;
    while (await db.restaurant.findUnique({ where: { slug } })) {
      slug = `${baseSlug}-${counter}`;
      counter++;
    }

    // Transaction — restaurant + owner link + default outlet sab ek saath
    const result = await db.$transaction(async (tx) => {
      // Restaurant banao
      const restaurant = await tx.restaurant.create({
        data: {
          name: name.trim(),
          slug,
          description: description?.trim() || null,
          address: address?.trim() || null,
          city: city?.trim() || null,
          phone: phone?.trim() || null,
          email: email?.trim() || null,
          gstNumber: gstNumber?.trim() || null,
          googleReviewUrl: googleReviewUrl?.trim() || null,
          taxPercent: 0, // GST owner Settings mein khud ON karega
        },
      });

      // Owner ko restaurant se link karo
      await tx.restaurantUser.create({
        data: {
          userId: session.userId,
          restaurantId: restaurant.id,
          role: "OWNER",
        },
      });

      // Default outlet banao
      const outlet = await tx.outlet.create({
        data: {
          restaurantId: restaurant.id,
          name: "Main Branch",
          address: address?.trim() || null,
          city: city?.trim() || null,
          phone: phone?.trim() || null,
        },
      });

      // Owner ne setup se pehle jo plan liya tha, usse is restaurant se jodo
      await tx.subscription.updateMany({
        where: { userId: session.userId, restaurantId: null, status: "ACTIVE" },
        data: { restaurantId: restaurant.id },
      });

      return { restaurant, outlet };
    });

    // Session update — ab restaurant linked hai
    session.restaurantId = result.restaurant.id;
    session.restaurantName = result.restaurant.name;
    session.role = "OWNER";
    await session.save();

    return NextResponse.json({
      success: true,
      data: {
        restaurant: result.restaurant,
        outlet: result.outlet,
      },
    });
  } catch (error) {
    console.error("Create restaurant error:", error);
    return NextResponse.json(
      { success: false, error: "Something went wrong" },
      { status: 500 }
    );
  }
}
// PATCH — Restaurant update karo
export async function PATCH(request: Request) {
  try {
    const auth = await requireAuth("settings");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const session = await getSession();

    const body = await request.json();

    // Tax 0–28%, service charge 0–20% — galat value se bill bigadta hai
    const pct = (v: unknown, max: number) => {
      if (v === undefined || v === "") return undefined;
      const n = parseFloat(String(v));
      return Number.isFinite(n) && n >= 0 && n <= max ? n : NaN;
    };
    const taxPercent = pct(body.taxPercent, 28);
    const serviceChargePercent = pct(body.serviceChargePercent, 20);
    if (Number.isNaN(taxPercent) || Number.isNaN(serviceChargePercent)) {
      return NextResponse.json(
        { success: false, error: "Tax must be 0–28% and service charge 0–20%" },
        { status: 400 }
      );
    }

    const updated = await db.restaurant.update({
      where: { id: ctx.restaurantId },
      data: {
        name: body.name?.trim() || undefined,
        description: body.description?.trim() || undefined,
        address: body.address?.trim() || undefined,
        city: body.city?.trim() || undefined,
        phone: body.phone?.trim() || undefined,
        email: body.email?.trim() || undefined,
        gstNumber: body.gstNumber?.trim() || undefined,
        googleReviewUrl: body.googleReviewUrl?.trim() || undefined,
        instagramUrl: body.instagramUrl?.trim() || undefined,
        taxPercent,
        serviceChargePercent,
        collectCustomerName: body.collectCustomerName,
        collectCustomerPhone: body.collectCustomerPhone,
      },
    });

    // Session mein naam update karo
    if (body.name) {
      session.restaurantName = body.name.trim();
      await session.save();
    }

    return NextResponse.json({ success: true, data: updated });
  } catch (error) {
    console.error("Update restaurant error:", error);
    return NextResponse.json(
      { success: false, error: "Something went wrong" },
      { status: 500 }
    );
  }
}