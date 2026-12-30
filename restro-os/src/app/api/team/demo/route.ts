import { NextResponse } from "next/server";
import { rateLimit } from "@/lib/rate-limit";
import { DEMO_APPS } from "@/lib/team-roles";
import { getTeamUser, newDemoTicket, saveTeamSession } from "@/lib/team";

// Relative pata (poora URL nahi) — live pe hotel / gym / billiard alag server hain, request.url wahan ka hota hai
const go = (path: string) => new NextResponse(null, { status: 303, headers: { Location: path, "Cache-Control": "no-store" } });

// "Open demo" button (form POST, nayi tab mein) → us app ka /api/auth/demo ek baar wale ticket ke saath
export async function POST(request: Request) {
  try {
    const user = await getTeamUser();
    if (!user) return go("/team/login");
    if (user.mustChangePassword) return go("/team");
    if (!(await rateLimit(`demo-ticket:${user.id}`, 60, 15 * 60_000))) return go("/team?problem=busy");

    const product = String((await request.formData().catch(() => null))?.get("product") || "");
    const app = DEMO_APPS.find((a) => a.product === product);
    if (!app) return go("/team?problem=error");
    const token = await newDemoTicket(user.id, app.product);
    if (!token) return go("/team?problem=notready");

    // Sales panel se aaya ho toh bhi Team login bana rahe — restaurant demo restaurant wali cookie le leta hai
    await saveTeamSession(user);
    return go(`${app.base}/api/auth/demo?t=${token}`);
  } catch (error) {
    console.error("Demo ticket error:", error);
    return go("/team?problem=error");
  }
}
