import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { shortSiteName } from "@/lib/site-routes";

// Chhota pata aadant28.in/<name> kis ki site hai — middleware.ts (edge) yahan poochhta hai, kyunki edge pe database nahi.
// Jawab: { kind: "HOTEL" | "RESTAURANT" | null }. Site band / plan khatam ho toh bhi kind aata hai — woh page khud "not available" dikhata hai.
// Site ke naam waise bhi public hain (pata hi naam hai), isliye login nahi. Jawab CDN pe thodi der yaad rehta hai.
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const name = shortSiteName(`/${new URL(request.url).searchParams.get("name") ?? ""}`);
  let kind: "HOTEL" | "RESTAURANT" | null = null;
  if (name) {
    const site = await db.businessSite.findUnique({ where: { name }, select: { restaurantId: true } });
    if (site) {
      const r = await db.restaurant.findUnique({ where: { id: site.restaurantId }, select: { businessType: true } });
      if (r?.businessType === "HOTEL" || r?.businessType === "RESTAURANT") kind = r.businessType;
    }
  }
  // Mili site 60 sec, na mili 15 sec (owner naya naam rakhe toh jaldi khul jaye)
  const age = kind ? 60 : 15;
  return NextResponse.json({ kind }, { headers: { "Cache-Control": `public, max-age=0, s-maxage=${age}` } });
}
