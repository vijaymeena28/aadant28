import { NextResponse } from "next/server";
import { getSession, sessionIsCurrent } from "@/lib/auth";
import { getTeamUser } from "@/lib/team";

// Relative pata (poora URL nahi) — live pe hotel / gym / billiard alag server hain, request.url wahan ka hota hai
const go = (path: string) => new NextResponse(null, { status: 303, headers: { Location: path, "Cache-Control": "no-store" } });

// Team page → "Admin panel" (sirf admin). Aam login jaisa session banata hai; email ka code admin panel phir bhi maangta hai.
export async function POST() {
  try {
    const user = await getTeamUser();
    if (!user) return go("/team/login");
    if (!user.isAdmin) return go("/team");
    const session = await getSession();
    // Admin panel isi browser mein pehle se khula ho toh wahi (code dobara nahi)
    if (session.userId !== user.id || session.demo || !sessionIsCurrent(session, user)) {
      session.userId = user.id;
      session.email = user.email;
      session.name = user.name;
      session.isSaasAdmin = true;
      session.sessionVersion = user.sessionVersion;
      delete session.restaurantId;
      delete session.restaurantName;
      delete session.role;
      delete session.outletId;
      delete session.adminOk;
      delete session.demo;
      await session.save();
    }
    return go("/admin");
  } catch (error) {
    console.error("Team admin open error:", error);
    return go("/team?problem=error");
  }
}
