import { NextResponse } from "next/server";
import { PRODUCT } from "@/lib/product";
import { db } from "@/lib/db";
import { getLiveSession } from "@/lib/live-session";
import { requireAuth } from "@/lib/api";
import { PREP_HOURS, REPORT_HOURS } from "@/lib/prep-hours";
import { userHasAccess } from "@/lib/subscription";
import { cleanUpi } from "@/lib/tips";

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
        // Sirf restaurant plan — hotel ka plan hotel-os mein judta hai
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

    // Tax 0–28%, service charge 0–20% — galat value se bill bigadta hai
    const pct = (v: unknown, max: number) => {
      if (v === undefined || v === "") return undefined;
      const n = parseFloat(String(v));
      return Number.isFinite(n) && n >= 0 && n <= max ? n : NaN;
    };
    // Social links — bheja hai toh check karo; khaali = hata do (customer ko button nahi dikhega)
    const link = (v: unknown) => {
      if (v === undefined) return undefined;
      const t = String(v ?? "").trim();
      if (!t) return null;
      return /^https?:\/\/\S+\.\S+/i.test(t) && t.length <= 300 ? t : NaN;
    };
    const googleReviewUrl = link(body.googleReviewUrl);
    const instagramUrl = link(body.instagramUrl);
    const facebookUrl = link(body.facebookUrl);
    if ([googleReviewUrl, instagramUrl, facebookUrl].some((v) => typeof v === "number")) {
      return NextResponse.json(
        { success: false, error: "Links must start with https:// (copy the full page link)" },
        { status: 400 }
      );
    }
    let whatsappNumber: string | null | undefined;
    if (body.whatsappNumber !== undefined) {
      const digits = String(body.whatsappNumber ?? "").replace(/\D/g, "").slice(-10);
      if (digits && !/^[6-9]\d{9}$/.test(digits)) {
        return NextResponse.json(
          { success: false, error: "WhatsApp number must be a valid 10-digit mobile number" },
          { status: 400 }
        );
      }
      whatsappNumber = digits || null;
    }
    // Sab staff ka common tip UPI — khaali = hatao
    let tipUpiId: string | null | undefined;
    if (body.tipUpiId !== undefined) {
      const v = cleanUpi(body.tipUpiId);
      if (v === false) return NextResponse.json({ success: false, error: "Please enter a valid tips UPI ID (e.g. name@okaxis)" }, { status: 400 });
      tipUpiId = v;
    }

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

    const taxPercent = pct(body.taxPercent, 28);
    const serviceChargePercent = pct(body.serviceChargePercent, 20);
    if (Number.isNaN(taxPercent) || Number.isNaN(serviceChargePercent)) {
      return NextResponse.json(
        { success: false, error: "Tax must be 0–28% and service charge 0–20%" },
        { status: 400 }
      );
    }

    // Kitchen der alert: 0 (band) ya 5–90 minute
    let kitchenAlertMinutes: number | undefined;
    if (body.kitchenAlertMinutes !== undefined) {
      const m = Math.round(Number(body.kitchenAlertMinutes));
      if (!Number.isFinite(m) || (m !== 0 && (m < 5 || m > 90))) {
        return NextResponse.json({ success: false, error: "Kitchen alert must be 0 (off) or 5–90 minutes" }, { status: 400 });
      }
      kitchenAlertMinutes = m;
    }

    // "Kal ki tayari" notification ka samay — "" / null = band
    let prepNotifyHour: number | null | undefined;
    if (body.prepNotifyHour !== undefined) {
      if (body.prepNotifyHour === null || body.prepNotifyHour === "" || body.prepNotifyHour === "off") prepNotifyHour = null;
      else {
        const h = Number(body.prepNotifyHour);
        if (!PREP_HOURS.includes(h)) return NextResponse.json({ success: false, error: "Pick a valid notification time" }, { status: 400 });
        prepNotifyHour = h;
      }
    }

    // Din ka hisaab notification ka samay
    let reportHour: number | null | undefined;
    if (body.reportHour !== undefined) {
      if (body.reportHour === null || body.reportHour === "" || body.reportHour === "off") reportHour = null;
      else {
        const h = Number(body.reportHour);
        if (!REPORT_HOURS.includes(h)) return NextResponse.json({ success: false, error: "Pick a valid report time" }, { status: 400 });
        reportHour = h;
      }
    }

    // Jhatpat instruction buttons — max 12, har ek 30 akshar tak
    let quickNotes: string[] | undefined;
    if (Array.isArray(body.quickNotes)) {
      quickNotes = Array.from(new Set(body.quickNotes.map((n: unknown) => String(n ?? "").trim().slice(0, 30)).filter(Boolean))).slice(0, 12) as string[];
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
        googleReviewUrl: googleReviewUrl as string | null | undefined,
        instagramUrl: instagramUrl as string | null | undefined,
        facebookUrl: facebookUrl as string | null | undefined,
        whatsappNumber,
        tipUpiId,
        logo,
        taxPercent,
        serviceChargePercent,
        kitchenAlertMinutes,
        prepNotifyHour,
        reportHour,
        quickNotes,
        showPopular: typeof body.showPopular === "boolean" ? body.showPopular : undefined,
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