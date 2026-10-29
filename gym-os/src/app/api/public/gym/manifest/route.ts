import { NextResponse } from "next/server";
import { db } from "@/lib/db";

// Member page ka manifest — "Add to Home Screen" pe member ka apna page khule (iPhone pe notification isi se chalte hain)
export async function GET(request: Request) {
  const t = new URL(request.url).searchParams.get("t") || "";
  const m = t ? await db.gymMember.findUnique({ where: { portalToken: t }, select: { restaurantId: true } }).catch(() => null) : null;
  const r = m ? await db.restaurant.findUnique({ where: { id: m.restaurantId }, select: { name: true } }) : null;
  const name = r?.name ?? "My Gym";
  return NextResponse.json(
    {
      name,
      short_name: name.slice(0, 12),
      id: `/gym/m/${t}`,
      start_url: `/gym/m/${t}`,
      scope: "/gym/",
      display: "standalone",
      background_color: "#ffffff",
      theme_color: "#0F2E57",
      icons: [
        { src: "/gym/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
        { src: "/gym/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      ],
    },
    { headers: { "content-type": "application/manifest+json" } }
  );
}
