import { NextResponse } from "next/server";
import { getSocialLinks } from "@/lib/site-settings";

// GET — Contact Us popup ke WhatsApp / Instagram links
export async function GET() {
  const links = await getSocialLinks();
  return NextResponse.json({ success: true, data: { whatsappHref: links.whatsappHref, instagramHref: links.instagramHref } });
}
