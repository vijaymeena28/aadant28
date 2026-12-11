import { NextResponse } from "next/server";

// Site chal rahi hai ya nahi — bahar ki uptime service (UptimeRobot) har 5 minute yahan aati hai; jawab na mile toh admin ko email.
// Database jaan-boojh kar nahi chhoote: har 5 minute ka query raat ko bhi database jagaye rakhta (Neon ka kharcha badhta).
// Database ki galti waise bhi alert email (lib/alert.ts) se aati hai.
export const dynamic = "force-dynamic";

const headers = { "Cache-Control": "no-store" };

export function GET() {
  return NextResponse.json({ ok: true }, { headers });
}

export function HEAD() {
  return new NextResponse(null, { status: 200, headers });
}
