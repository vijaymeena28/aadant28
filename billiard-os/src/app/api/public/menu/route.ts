import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getPublicMenu, getUpsellSuggestions, getActiveOffers, getPopularItemIds } from "@/lib/menu-cache";
import { availableModes, getPaymentSettings } from "@/lib/payments";
import { outletHasAccess } from "@/lib/subscription";
import { outletRef } from "@/lib/outlets";
import { getActiveRewards, getProgram } from "@/lib/loyalty";

// GET — Public menu data (no login needed)
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const slug = searchParams.get("slug");
    const tableQrId = searchParams.get("tableQrId");

    if (!slug || !tableQrId) {
      return NextResponse.json(
        { success: false, error: "Restaurant and table info required" },
        { status: 400 }
      );
    }

    // Restaurant (slug se) aur table (QR se) ek saath dhundho
    const [restaurant, table] = await Promise.all([
      db.restaurant.findUnique({
        where: { slug, isActive: true },
        select: {
          id: true,
          name: true,
          slug: true,
          logo: true,
          description: true,
          currency: true,
          taxPercent: true,
          googleReviewUrl: true,
          instagramUrl: true,
          facebookUrl: true,
          whatsappNumber: true,
          collectCustomerName: true,
          collectCustomerPhone: true,
          requireConsent: true,
          quickNotes: true,
          showPopular: true,
        },
      }),
      db.table.findUnique({
        where: { qrCodeId: tableQrId, isActive: true, qrActive: true },
        include: { outlet: true },
      }),
    ]);

    if (!restaurant) {
      return NextResponse.json(
        { success: false, error: "Restaurant not found" },
        { status: 404 }
      );
    }

    if (!table) {
      return NextResponse.json(
        { success: false, error: "Invalid QR code or table not found" },
        { status: 404 }
      );
    }

    // Verify table belongs to this restaurant
    if (table.outlet.restaurantId !== restaurant.id) {
      return NextResponse.json(
        { success: false, error: "Table does not belong to this restaurant" },
        { status: 403 }
      );
    }

    // Plan check, menu (cached), payment options, stamp card — sab ek saath (pehle ek ke baad ek the)
    const [hasAccess, filteredCategories, paymentSettings, program, rewards, suggestions, offers, popular] = await Promise.all([
      // Is branch ka plan (main = restaurant ka, baaki = branch ka apna)
      outletRef(restaurant.id, table.outletId).then((o) => outletHasAccess(restaurant.id, o)),
      getPublicMenu(restaurant.id, table.outletId),
      getPaymentSettings(restaurant.id),
      getProgram(restaurant.id),
      getActiveRewards(restaurant.id),
      // Sujhav na bane toh bhi menu khule
      getUpsellSuggestions(restaurant.id, table.outletId).catch(() => ({} as Record<string, string[]>)),
      getActiveOffers(restaurant.id).catch(() => []),
      // Owner ne band kiya ho toh nahi
      restaurant.showPopular ? getPopularItemIds(restaurant.id, table.outletId).catch(() => [] as string[]) : Promise.resolve([] as string[]),
    ]);

    // Restaurant ka plan expire — online ordering band
    if (!hasAccess) {
      return NextResponse.json(
        { success: false, error: "Online ordering is not available right now. Please order with the staff." },
        { status: 403 }
      );
    }

    // Owner ne kaunse payment options ON kiye hain (koi secret nahi)
    const paymentModes = availableModes(paymentSettings);

    // Stamp card ON hai toh customer ko rewards dikhao
    const loyalty = program.enabled
      ? {
          cardName: program.cardName,
          stampIcon: program.stampIcon,
          expiryDays: program.expiryDays,
          rewards: rewards.map((r) => ({ title: r.title, stampsRequired: r.stampsRequired })),
        }
      : null;

    return NextResponse.json({
      success: true,
      data: {
        restaurant,
        outlet: {
          id: table.outlet.id,
          name: table.outlet.name,
        },
        table: {
          id: table.id,
          label: table.label,
          qrCodeId: table.qrCodeId,
        },
        categories: filteredCategories,
        paymentModes,
        loyalty,
        suggestions,
        offers,
        popular,
      },
    });
  } catch (error) {
    console.error("Public menu error:", error);
    return NextResponse.json(
      { success: false, error: "Something went wrong" },
      { status: 500 }
    );
  }
}