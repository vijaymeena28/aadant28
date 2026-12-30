import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { getTeamSession } from "@/lib/team";

// Team page ka logout — team cookie, aur restaurant app mein khula demo ya isi vyakti ka login (jaise Admin panel).
// Baaki 3 app ka demo browser khud band karta hai: DELETE /hotel/api/auth/demo ... (unki cookie yahan nahi aati)
export async function POST() {
  try {
    const team = await getTeamSession();
    const session = await getSession();
    if (session.demo || !session.userId || !team.userId || session.userId === team.userId) session.destroy();
    team.destroy();
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Team logout error:", error);
    return NextResponse.json({ success: false, error: "Logout failed" }, { status: 500 });
  }
}
