import { NextResponse } from "next/server";
import { randomBytes } from "crypto";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireAuth, jsonError } from "@/lib/api";

const schema = z.object({
  invoiceId: z.string().uuid(),
  phone: z.string().trim().regex(/^[6-9]\d{9}$/, "Enter a valid 10-digit mobile number").optional(),
});

// POST — bill ka WhatsApp link: lamba random code (tukke se doosre ka bill na khule) + customer ka number
export async function POST(request: Request) {
  try {
    const auth = await requireAuth("billing");
    if (auth.error) return auth.error;
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError(parsed.error.issues[0]?.message || "Invalid request", 400);

    const inv = await db.invoice.findFirst({
      where: { id: parsed.data.invoiceId, restaurantId: auth.ctx.restaurantId },
      select: { id: true, shareToken: true, customerPhone: true, customerName: true, invoiceNumber: true, total: true, restaurantName: true },
    });
    if (!inv) return jsonError("Bill not found", 404);

    const token = inv.shareToken || randomBytes(18).toString("base64url");
    const phone = parsed.data.phone || inv.customerPhone?.replace(/\D/g, "").slice(-10) || null;
    if (!inv.shareToken || (parsed.data.phone && parsed.data.phone !== inv.customerPhone)) {
      await db.invoice.update({
        where: { id: inv.id },
        data: { shareToken: token, ...(parsed.data.phone ? { customerPhone: parsed.data.phone } : {}) },
      });
    }

    const origin = process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "") || new URL(request.url).origin;
    const url = `${origin}/billiard/bill/${token}`;
    const first = inv.customerName?.split(" ")[0];
    const text = `Hi${first ? ` ${first}` : ""}! Thank you for dining at ${inv.restaurantName}. Your bill ${inv.invoiceNumber} (₹${Number(inv.total).toFixed(0)}): ${url}`;
    return NextResponse.json({ success: true, data: { url, phone, text } });
  } catch (error) {
    console.error("Bill share error:", error);
    return jsonError("Something went wrong", 500);
  }
}
