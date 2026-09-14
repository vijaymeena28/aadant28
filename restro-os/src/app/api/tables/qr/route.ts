import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import QRCode from "qrcode";

// GET — QR code generate karo for a table
export async function GET(request: Request) {
  try {
    const session = await getSession();
    if (!session.userId || !session.restaurantId) {
      return NextResponse.json(
        { success: false, error: "Not logged in" },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(request.url);
    const tableId = searchParams.get("tableId");

    if (!tableId) {
      return NextResponse.json(
        { success: false, error: "Table ID required" },
        { status: 400 }
      );
    }

    // Table dhundho + verify restaurant ownership
    const table = await db.table.findFirst({
      where: { id: tableId },
      include: { outlet: true },
    });

    if (!table || table.outlet.restaurantId !== session.restaurantId) {
      return NextResponse.json(
        { success: false, error: "Table not found" },
        { status: 404 }
      );
    }

    // Restaurant slug dhundho
    const restaurant = await db.restaurant.findUnique({
      where: { id: session.restaurantId },
    });

    if (!restaurant) {
      return NextResponse.json(
        { success: false, error: "Restaurant not found" },
        { status: 404 }
      );
    }

    // QR URL banao
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3004";
    const qrUrl = `${baseUrl}/r/${restaurant.slug}/table/${table.qrCodeId}`;

    // QR code generate karo as data URL (base64 image)
    const qrDataUrl = await QRCode.toDataURL(qrUrl, {
      width: 400,
      margin: 2,
      color: { dark: "#000000", light: "#FFFFFF" },
      errorCorrectionLevel: "H",
    });

    return NextResponse.json({
      success: true,
      data: {
        tableId: table.id,
        label: table.label,
        qrCodeId: table.qrCodeId,
        qrUrl,
        qrImage: qrDataUrl,
      },
    });
  } catch (error) {
    console.error("QR generation error:", error);
    return NextResponse.json(
      { success: false, error: "Something went wrong" },
      { status: 500 }
    );
  }
}