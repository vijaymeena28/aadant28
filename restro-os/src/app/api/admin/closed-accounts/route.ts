// Admin: owner ne "Delete my account" kiya, abhi 30 din ke andar. Dekhna + wapas chalu karna.
// Owner support@ pe email kare ("galti se ho gaya") tabhi wapas chalu karo. lib/account-purge.ts
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/admin";
import { logAdmin } from "@/lib/admin-log";
import { pendingClosedAccounts, restoreClosedAccount } from "@/lib/account-purge";

export async function GET() {
  try {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;
    return NextResponse.json({ success: true, data: await pendingClosedAccounts() });
  } catch (error) {
    console.error("Admin closed accounts GET error:", error);
    return NextResponse.json({ success: false, error: "Something went wrong" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;
    const parsed = z.object({ userId: z.string().min(1).max(64) }).safeParse(await request.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ success: false, error: "Invalid request" }, { status: 400 });

    const result = await restoreClosedAccount(parsed.data.userId);
    if (!result.ok) return NextResponse.json({ success: false, error: result.error }, { status: 400 });
    await logAdmin(request, auth.admin.id, "ACCOUNT_RESTORE", "User", parsed.data.userId, { businesses: result.businesses });
    return NextResponse.json({ success: true, data: { message: "Account is open again" } });
  } catch (error) {
    console.error("Admin closed accounts POST error:", error);
    return NextResponse.json({ success: false, error: "Something went wrong" }, { status: 500 });
  }
}
