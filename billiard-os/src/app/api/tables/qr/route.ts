import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAuth } from "@/lib/api";
import QRCode from "qrcode";

// GET — QR code generate karo for a table
export async function GET(request: Request) {
  try {
    const auth = await requireAuth("tables");
    if (auth.error) return auth.error;
    const { ctx } = auth;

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
      include: { outlet: true, diningArea: { select: { name: true } } },
    });

    if (!table || table.outlet.restaurantId !== ctx.restaurantId) {
      return NextResponse.json(
        { success: false, error: "Table not found" },
        { status: 404 }
      );
    }

    // Restaurant slug dhundho
    const restaurant = await db.restaurant.findUnique({
      where: { id: ctx.restaurantId },
    });

    if (!restaurant) {
      return NextResponse.json(
        { success: false, error: "Restaurant not found" },
        { status: 404 }
      );
    }

    // QR URL banao
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
    const qrUrl = `${baseUrl}/billiard/r/${restaurant.slug}/table/${table.qrCodeId}`;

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
        areaName: table.diningArea.name,
        restaurantName: restaurant.name,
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