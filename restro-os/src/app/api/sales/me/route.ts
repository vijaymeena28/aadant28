import { NextResponse } from "next/server";
import { jsonError } from "@/lib/api";
import { agentReport, requireSales } from "@/lib/sales";

// Sales person ka apna hisaab — sirf apne clients, commission, payments aur details (admin ka note nahi)
export async function GET() {
  try {
    const auth = await requireSales();
    if (auth.error) return auth.error;
    const report = await agentReport(auth.agent.id);
    if (!report) return jsonError("Account not found", 404);
    const { note: _note, ...agent } = report.agent;
    void _note;
    return NextResponse.json({ success: true, data: { ...report, agent } });
  } catch (error) {
    console.error("Sales report failed:", error);
    return jsonError("Could not load your account", 500);
  }
}
