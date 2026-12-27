import { NextResponse } from "next/server";
import { handleWaWebhook, verifyMetaSignature, waVerifyToken } from "@/lib/wa-inbox";

// AADANT28 ke WhatsApp Cloud API number ka webhook (customers ke message → Admin → WhatsApp)
// Meta → App → WhatsApp → Configuration → Callback URL: <APP_URL>/api/webhooks/whatsapp
// Verify token = WHATSAPP_VERIFY_TOKEN, field "messages" subscribe

// GET — Meta pehli baar address check karta hai
export async function GET(request: Request) {
  const p = new URL(request.url).searchParams;
  const token = waVerifyToken();
  if (token && p.get("hub.mode") === "subscribe" && p.get("hub.verify_token") === token) {
    return new Response(p.get("hub.challenge") ?? "", { status: 200, headers: { "Content-Type": "text/plain" } });
  }
  return new Response("Forbidden", { status: 403 });
}

// POST — naye message aur bheje gaye message ka status
export async function POST(request: Request) {
  const raw = await request.text();
  if (!verifyMetaSignature(raw, request.headers.get("x-hub-signature-256"))) {
    // console.error = admin ko alert email (lib/alert.ts)
    console.error("WhatsApp webhook: signature did not match (check WHATSAPP_APP_SECRET in Vercel = Meta App secret)");
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  try {
    await handleWaWebhook(JSON.parse(raw));
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("WhatsApp webhook error:", error);
    // 500 pe Meta dobara bhejega (wamid se do baar save nahi hoga)
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
