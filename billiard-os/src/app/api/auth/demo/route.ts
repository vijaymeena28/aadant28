import { NextResponse } from "next/server";
import { PRODUCT } from "@/lib/product";
import { getSession } from "@/lib/auth";
import { redeemDemoTicket } from "@/lib/demo";
import { clientIp, rateLimit } from "@/lib/rate-limit";

// Relative pata (poora URL nahi) — live pe hotel / gym / billiard alag server hain, request.url wahan ka hota hai
const go = (path: string) => new NextResponse(null, { status: 303, headers: { Location: path, "Cache-Control": "no-store" } });

// AADANT28 team ka "Open demo" — Team page (restaurant app) ek baar wala ticket bana ke yahan bhejta hai; is app ke
// common demo business mein login. Is browser mein isi app ka apna login ho toh uski jagah demo khulta hai.
export async function GET(request: Request) {
  try {
    if (!(await rateLimit(`demo-open:${clientIp(request)}`, 60, 15 * 60_000))) return go("/team?problem=busy");
    const r = await redeemDemoTicket(new URL(request.url).searchParams.get("t") || "", PRODUCT);
    if (!r) return go("/team?problem=ticket");

    const session = await getSession();
    session.userId = r.user.id;
    session.email = r.user.email;
    session.name = r.user.name;
    session.isSaasAdmin = false;
    session.sessionVersion = r.user.sessionVersion;
    session.restaurantId = r.business.id;
    session.restaurantName = r.business.name;
    session.role = "OWNER";
    session.demo = r.opener;
    delete session.outletId;
    delete session.adminOk;
    await session.save();
    return go("/billiard/dashboard");
  } catch (error) {
    console.error("Demo open error:", error);
    return go("/team?problem=error");
  }
}

// Team page se logout — khula hua demo bhi band (apna asli business login ho toh use nahi chhoota)
export async function DELETE() {
  const session = await getSession();
  // getSession team se hataye gaye ka "demo" pehle hi mita deta hai — tab userId khaali hota hai
  if (session.demo || !session.userId) session.destroy();
  return NextResponse.json({ success: true });
}
