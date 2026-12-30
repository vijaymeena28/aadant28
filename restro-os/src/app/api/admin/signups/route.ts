// SHARED (sab apps) — admin: register hue accounts jinka abhi koi business nahi bana (setup se pehle atke).
// Har app ka plan alag dikhta hai; plan dena: /api/admin/plans (action "grantUser")
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/admin";
import { isFreeUser } from "@/lib/subscription";

export async function GET() {
  try {
    const auth = await requireAdmin();
    if (auth.error) return auth.error;

    const [candidates, plans] = await Promise.all([
      // Business ka owner ya staff nahi — sirf account bana hai
      db.user.findMany({
        // Team Login wale (Admin → Team) signup nahi hain
        where: { isSaasAdmin: false, restaurantUsers: { none: {} }, teamMember: { is: null } },
        orderBy: { createdAt: "desc" },
        take: 1000,
        select: { id: true, name: true, email: true, phone: true, createdAt: true, signupProduct: true, signupSource: true, signupCampaign: true, isSaasAdmin: true },
      }),
      db.plan.findMany({
        where: { isActive: true },
        orderBy: [{ product: "asc" }, { sortOrder: "asc" }],
        select: { id: true, displayName: true, product: true },
      }),
    ]);

    // Hataaye gaye staff ka login bhi bina business ke bachta hai — woh signup nahi
    const staffIds = new Set(
      (await db.staffMember.findMany({ where: { userId: { in: candidates.map((u) => u.id) } }, select: { userId: true } })).map((s) => s.userId)
    );
    const users = candidates.filter((u) => !staffIds.has(u.id));

    // Har app ka sabse aakhri plan (chal raha ho ya khatam)
    const subs = await db.subscription.findMany({
      where: { userId: { in: users.map((u) => u.id) }, status: "ACTIVE", endDate: { not: null } },
      select: { id: true, userId: true, product: true, endDate: true, source: true, plan: { select: { displayName: true } } },
      orderBy: { endDate: "desc" },
    });

    const now = new Date();
    const data = users.map((u) => {
      const latest = new Map<string, (typeof subs)[number]>();
      for (const s of subs) if (s.userId === u.id && !latest.has(s.product)) latest.set(s.product, s);
      return {
        id: u.id,
        name: u.name,
        email: u.email,
        phone: u.phone,
        createdAt: u.createdAt,
        signupProduct: u.signupProduct,
        signupSource: u.signupSource,
        signupCampaign: u.signupCampaign,
        freeAccount: isFreeUser(u),
        plans: [...latest.values()].map((s) => ({
          id: s.id,
          product: s.product,
          name: s.plan.displayName,
          source: s.source,
          endDate: s.endDate,
          active: s.endDate! >= now,
        })),
      };
    });

    return NextResponse.json({ success: true, data: { users: data, plans } });
  } catch (error) {
    console.error("Admin signups error:", error);
    return NextResponse.json({ success: false, error: "Something went wrong" }, { status: 500 });
  }
}
