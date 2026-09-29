import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { availableModes, getPaymentSettings } from "@/lib/payments";
import { restaurantHasAccess } from "@/lib/subscription";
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

    // Restaurant dhundho slug se
    const restaurant = await db.restaurant.findUnique({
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
        collectCustomerName: true,
        collectCustomerPhone: true,
        requireConsent: true,
      },
    });

    if (!restaurant) {
      return NextResponse.json(
        { success: false, error: "Restaurant not found" },
        { status: 404 }
      );
    }

    // Restaurant ka plan expire — online ordering band
    if (!(await restaurantHasAccess(restaurant.id))) {
      return NextResponse.json(
        { success: false, error: "Online ordering is not available right now. Please order with the staff." },
        { status: 403 }
      );
    }

    // Table dhundho QR code ID se
    const table = await db.table.findUnique({
      where: { qrCodeId: tableQrId, isActive: true, qrActive: true },
      include: { outlet: true },
    });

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

    // Menu categories + items lao
    const categories = await db.menuCategory.findMany({
      where: { outletId: table.outletId, isActive: true },
      include: {
        items: {
          where: { isAvailable: true },
          orderBy: { sortOrder: "asc" },
          include: {
            variants: {
              where: { isAvailable: true },
              orderBy: { sortOrder: "asc" },
            },
            addons: {
              where: { isAvailable: true },
              orderBy: { sortOrder: "asc" },
            },
          },
        },
      },
      orderBy: { sortOrder: "asc" },
    });

    // Sirf woh categories bhejo jinme items hain
    const filteredCategories = categories.filter((cat) => cat.items.length > 0);

    // Owner ne kaunse payment options ON kiye hain (koi secret nahi)
    const paymentModes = availableModes(await getPaymentSettings(restaurant.id));

    // Stamp card ON hai toh customer ko rewards dikhao
    const program = await getProgram(restaurant.id);
    const loyalty = program.enabled
      ? {
          cardName: program.cardName,
          stampIcon: program.stampIcon,
          rewards: (await getActiveRewards(restaurant.id)).map((r) => ({ title: r.title, stampsRequired: r.stampsRequired })),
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