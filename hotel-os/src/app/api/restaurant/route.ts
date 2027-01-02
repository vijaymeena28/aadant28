// Hotel ki details — GET (apna hotel), POST (setup), PATCH (settings). DB table ka naam "restaurants" hi hai (dono product ek table).
import { NextResponse } from "next/server";
import { PRODUCT } from "@/lib/product";
import { db } from "@/lib/db";
import { getLiveSession } from "@/lib/live-session";
import { requireAuth } from "@/lib/api";
import { userHasAccess } from "@/lib/subscription";

// GET — Apne restaurant ki info lo
export async function GET() {
  try {
    const session = await getLiveSession();
    if (!session.userId) {
      return NextResponse.json(
        { success: false, error: "Not logged in" },
        { status: 401 }
      );
    }

    // User ke saare restaurants nikaalo
    const restaurantUsers = await db.restaurantUser.findMany({
      where: { userId: session.userId, isActive: true, restaurant: { businessType: PRODUCT } },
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
    const session = await getLiveSession();
    if (!session.userId) {
      return NextResponse.json(
        { success: false, error: "Not logged in" },
        { status: 401 }
      );
    }

    // Pehle plan, phir restaurant setup
    // Ek plan = ek business (subscription.ts). Usi app ka doosra business yahan se nahi banta — doosri jagah = Branch
    // (ek login mein sab, har branch ka apna plan). Jinke pehle se 2 business hain, unke har business ko apna plan chahiye.
    const alreadyOwns = await db.restaurantUser.findFirst({
      where: { userId: session.userId, role: "OWNER", isActive: true, restaurant: { businessType: PRODUCT } },
      select: { id: true },
    });
    if (alreadyOwns) {
      return NextResponse.json(
        { success: false, error: "You already have a business on this account. To open another location, add a branch from Branches — each branch has its own plan." },
        { status: 409 }
      );
    }

    if (!(await userHasAccess(session.userId))) {
      return NextResponse.json(
        { success: false, error: "Please subscribe to a plan before setting up your hotel." },
        { status: 402 }
      );
    }

    const body = await request.json();
    const { name, description, address, city, phone, email, gstNumber, googleReviewUrl } = body;

    if (!name || name.trim().length < 2) {
      return NextResponse.json(
        { success: false, error: "Please enter a hotel name (minimum 2 characters)" },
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
          businessType: PRODUCT,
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
          name: "Main Property",
          address: address?.trim() || null,
          city: city?.trim() || null,
          phone: phone?.trim() || null,
        },
      });

      // Owner ne setup se pehle jo plan liya tha, usse is restaurant se jodo
      await tx.subscription.updateMany({
        where: { userId: session.userId, restaurantId: null, status: "ACTIVE", product: PRODUCT },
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
    const session = await getLiveSession();

    const body = await request.json();

    // Logo — browser 300x300 chhota karke data URL bhejta hai; null/"" = hata do
    let logo: string | null | undefined;
    if (body.logo !== undefined) {
      const v = body.logo ? String(body.logo) : "";
      if (v && (!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(v) || v.length > 280_000)) {
        return NextResponse.json(
          { success: false, error: "Logo must be a PNG, JPG or WebP image under 200 KB" },
          { status: 400 }
        );
      }
      logo = v || null;
    }

    // Hotel — check-in / check-out samay "HH:MM"
    const hhmm = (v: unknown) => {
      if (v === undefined) return undefined;
      const t = String(v ?? "").trim();
      return /^([01]\d|2[0-3]):[0-5]\d$/.test(t) ? t : NaN;
    };
    const checkInTime = hhmm(body.checkInTime);
    const checkOutTime = hhmm(body.checkOutTime);
    if (typeof checkInTime === "number" || typeof checkOutTime === "number") {
      return NextResponse.json({ success: false, error: "Check-in / check-out time must be like 12:00" }, { status: 400 });
    }

    // Tax & charges (GST, service charge) — sirf owner badle; baaki staff ke save mein ye chhod do
    const isOwner = ctx.role === "OWNER";
    const pct = (v: unknown, max: number) => {
      if (v === undefined || !isOwner) return undefined;
      const x = Number(v);
      return Number.isFinite(x) && x >= 0 && x <= max ? Math.round(x * 100) / 100 : NaN;
    };
    const roomGstRate = body.roomGstRate === null ? (isOwner ? null : undefined) : pct(body.roomGstRate, 28);
    const extrasGstPercent = pct(body.extrasGstPercent, 28);
    const serviceChargePercent = pct(body.serviceChargePercent, 30);
    if ([roomGstRate, extrasGstPercent, serviceChargePercent].some((x) => typeof x === "number" && Number.isNaN(x))) {
      return NextResponse.json({ success: false, error: "GST must be 0 to 28% and service charge 0 to 30%" }, { status: 400 });
    }
    const ownerBool = (v: unknown) => (isOwner && typeof v === "boolean" ? v : undefined);

    // Advanced billing (admin ne chalu kiya ho tabhi) — room tariff ki limit (GST ke saath) aur meal plan ka GST %
    const planGstPercent = pct(body.planGstPercent, 28);
    let roomTariffCap: number | null | undefined;
    if (isOwner && body.roomTariffCap !== undefined) {
      const x = body.roomTariffCap === null || body.roomTariffCap === "" ? null : Number(body.roomTariffCap);
      if (x !== null && (!Number.isFinite(x) || x < 0 || x > 500000)) {
        return NextResponse.json({ success: false, error: "Room tariff limit must be a number" }, { status: 400 });
      }
      roomTariffCap = x === null || x === 0 ? null : Math.round(x * 100) / 100;
    }
    if (typeof planGstPercent === "number" && Number.isNaN(planGstPercent)) {
      return NextResponse.json({ success: false, error: "GST on the meal plan must be 0 to 28%" }, { status: 400 });
    }

    // Box khaali karke save kiya = purani cheez hata do; bheja hi nahi = waisa hi rehne do
    const blank = (v: unknown) => (v === undefined ? undefined : String(v ?? "").trim() || null);

    const updated = await db.restaurant.update({
      where: { id: ctx.restaurantId },
      data: {
        name: body.name?.trim() || undefined,
        description: blank(body.description),
        address: blank(body.address),
        city: blank(body.city),
        phone: blank(body.phone),
        email: blank(body.email),
        gstNumber: blank(body.gstNumber),
        logo,
        checkInTime,
        checkOutTime,
        roomGstEnabled: ownerBool(body.roomGstEnabled),
        roomGstRate,
        extrasGstPercent,
        extrasGstIncluded: ownerBool(body.extrasGstIncluded),
        serviceChargePercent,
        serviceOnExtras: ownerBool(body.serviceOnExtras),
        roomTariffCap,
        planGstPercent,
        // Roz ka report kitne baje (IST 0–23); null = band
        reportHour:
          body.reportHour === undefined
            ? undefined
            : body.reportHour === null || body.reportHour === "off" || body.reportHour === ""
              ? null
              : Number.isInteger(Number(body.reportHour)) && Number(body.reportHour) >= 0 && Number(body.reportHour) <= 23
                ? Number(body.reportHour)
                : undefined,
        // Weekend raatein 0–6 (Ravivar = 0)
        weekendDays: Array.isArray(body.weekendDays)
          ? Array.from(new Set(body.weekendDays.map(Number).filter((d: number) => Number.isInteger(d) && d >= 0 && d <= 6))) as number[]
          : undefined,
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