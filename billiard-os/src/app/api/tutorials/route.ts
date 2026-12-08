import { NextResponse } from "next/server";
import { getAppTutorials } from "@/lib/tutorials";

// Training video popup — is app ki videos (admin panel ke Settings se). Wahi jo website pe bhi dikhti hain.
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return NextResponse.json({ success: true, data: await getAppTutorials() });
  } catch (error) {
    console.error("Tutorials load failed:", error);
    return NextResponse.json({ success: false, error: "Could not load the video" }, { status: 500 });
  }
}
