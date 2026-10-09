import { NextResponse } from "next/server";
import { inboundConfigured, receiveInboundEmail, verifyResendWebhook } from "@/lib/hotel/ota-email";

// Resend inbound webhook (email.received) — MMT / Goibibo ke forward kiye email. Bina login; svix signature se pakka.
// Resend dashboard → Webhooks → URL: https://<domain>/hotel/api/public/inbound-email, event: email.received
export const maxDuration = 30;

export async function POST(request: Request) {
  if (!inboundConfigured()) return NextResponse.json({ success: false, error: "Not set up" }, { status: 503 });
  const body = await request.text();
  if (!verifyResendWebhook(body, request.headers)) return NextResponse.json({ success: false, error: "Bad signature" }, { status: 401 });

  let event: { type?: string; data?: { email_id?: string; to?: string[]; received_for?: string[] } };
  try {
    event = JSON.parse(body);
  } catch {
    return NextResponse.json({ success: false, error: "Bad JSON" }, { status: 400 });
  }
  // Baaki events (bheje gaye email ke) — chhod do, 200 taaki Resend dobara na bheje
  if (event.type !== "email.received" || !event.data?.email_id) return NextResponse.json({ success: true, data: { ignored: true } });

  try {
    const to = [...(event.data.to ?? []), ...(event.data.received_for ?? [])];
    const r = await receiveInboundEmail(event.data.email_id, to);
    return NextResponse.json({ success: true, data: r });
  } catch (error) {
    // 500 pe Resend kuch der baad dobara bhejta hai
    console.error("Inbound email error:", error);
    return NextResponse.json({ success: false, error: "Failed" }, { status: 500 });
  }
}
