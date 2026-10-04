import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireAuth, jsonError } from "@/lib/api";
import { platformClient, platformReady } from "@/lib/payments";
import { refreshLinkedAccountStatus } from "@/lib/linked-account";

// AADANT28 Payments — restaurant ka Razorpay Route "linked account"
// Customer AADANT28 ke Razorpay pe pay karta hai, Razorpay platform fee (PLATFORM_FEE_PERCENT) kaat ke baaki seedha is bank account mein bhejta hai

const schema = z.object({
  legalBusinessName: z.string().trim().min(3).max(120),
  businessType: z.enum(["individual", "proprietorship", "partnership", "private_limited", "llp", "not_yet_registered"]),
  contactName: z.string().trim().min(3).max(80),
  email: z.string().trim().email("Please enter a valid email"),
  phone: z.string().trim().regex(/^[6-9]\d{9}$/, "Please enter a valid 10-digit mobile number"),
  pan: z.string().trim().toUpperCase().regex(/^[A-Z]{5}[0-9]{4}[A-Z]$/, "Please enter a valid PAN (e.g. ABCDE1234F)"),
  street1: z.string().trim().min(3).max(100),
  street2: z.string().trim().max(100).optional(),
  city: z.string().trim().min(2).max(60),
  state: z.string().trim().min(2).max(60),
  postalCode: z.string().trim().regex(/^\d{6}$/, "Please enter a valid 6-digit PIN code"),
  accountNumber: z.string().trim().regex(/^\d{9,18}$/, "Please enter a valid bank account number"),
  ifsc: z.string().trim().toUpperCase().regex(/^[A-Z]{4}0[A-Z0-9]{6}$/, "Please enter a valid IFSC code"),
  beneficiaryName: z.string().trim().min(3).max(120),
});

// Razorpay ka error message owner ko samajh aaye
function razorpayMessage(err: unknown) {
  const e = err as { error?: { description?: string }; description?: string };
  return e?.error?.description || e?.description || "Razorpay could not process this request";
}

// GET — Status Razorpay se refresh karo
export async function GET() {
  try {
    const auth = await requireAuth("payments");
    if (auth.error) return auth.error;
    const settings = await refreshLinkedAccountStatus(auth.ctx.restaurantId);
    return NextResponse.json({
      success: true,
      data: { linkedAccountStatus: settings?.linkedAccountStatus ?? null },
    });
  } catch (error) {
    console.error("Refresh linked account error:", error);
    return jsonError(razorpayMessage(error), 502);
  }
}

// POST — Bank account jodo (Razorpay Route linked account banao)
export async function POST(request: Request) {
  try {
    const auth = await requireAuth("payments");
    if (auth.error) return auth.error;
    const { ctx } = auth;

    if (!platformReady()) return jsonError("AADANT28 Payments is not available yet", 503);

    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError(parsed.error.issues[0]?.message || "Invalid data", 400);
    const f = parsed.data;

    const restaurant = await db.restaurant.findUnique({ where: { id: ctx.restaurantId } });
    if (!restaurant) return jsonError("Restaurant not found", 404);

    let settings = await db.paymentSettings.upsert({
      where: { restaurantId: ctx.restaurantId },
      update: {},
      create: { restaurantId: ctx.restaurantId },
    });

    if (settings.linkedProductId && settings.linkedAccountStatus !== "needs_clarification") {
      return jsonError("A bank account is already linked. Contact support to change it.", 409);
    }

    const rzp = platformClient();

    try {
      // Step 1: Linked account (retry pe dobara nahi banta)
      let accountId = settings.linkedAccountId;
      if (!accountId) {
        const account = await rzp.accounts.create({
          email: f.email,
          phone: f.phone,
          type: "route",
          reference_id: restaurant.id.replace(/-/g, "").slice(0, 20),
          legal_business_name: f.legalBusinessName,
          customer_facing_business_name: restaurant.name,
          business_type: f.businessType,
          contact_name: f.contactName,
          profile: {
            category: "food",
            subcategory: "restaurant",
            addresses: {
              registered: {
                street1: f.street1,
                street2: f.street2 || f.city,
                city: f.city,
                state: f.state.toUpperCase(),
                postal_code: f.postalCode,
                country: "IN",
              },
            },
          },
          ...(restaurant.gstNumber ? { legal_info: { gst: restaurant.gstNumber } } : {}),
          notes: { restaurantId: restaurant.id },
        });
        accountId = account.id;
        settings = await db.paymentSettings.update({
          where: { restaurantId: ctx.restaurantId },
          data: { linkedAccountId: accountId, linkedAccountStatus: "created" },
        });
      }

      // Step 2: Stakeholder (owner ka PAN)
      if (settings.linkedAccountStatus === "created") {
        await rzp.stakeholders.create(accountId, {
          name: f.contactName,
          email: f.email,
          phone: { primary: f.phone },
          kyc: { pan: f.pan },
        } as Parameters<typeof rzp.stakeholders.create>[1]);
        settings = await db.paymentSettings.update({
          where: { restaurantId: ctx.restaurantId },
          data: { linkedAccountStatus: "stakeholder_added" },
        });
      }

      // Step 3: Route product + settlement bank account
      let productId = settings.linkedProductId;
      if (!productId) {
        const product = await rzp.products.requestProductConfiguration(accountId, {
          product_name: "route",
          tnc_accepted: true,
        });
        productId = product.id;
        await db.paymentSettings.update({
          where: { restaurantId: ctx.restaurantId },
          data: { linkedProductId: productId },
        });
      }

      const configured = await rzp.products.edit(accountId, productId, {
        settlements: {
          account_number: f.accountNumber,
          ifsc_code: f.ifsc,
          beneficiary_name: f.beneficiaryName,
        },
        tnc_accepted: true,
      });

      // Bank account number kabhi save nahi karte — sirf last 4 digit dikhane ke liye
      const saved = await db.paymentSettings.update({
        where: { restaurantId: ctx.restaurantId },
        data: {
          linkedAccountStatus: String(configured.activation_status || "under_review"),
          settlementAccountLast4: f.accountNumber.slice(-4),
        },
      });

      return NextResponse.json({ success: true, data: { linkedAccountStatus: saved.linkedAccountStatus } });
    } catch (err) {
      console.error("Linked account error:", err);
      return jsonError(razorpayMessage(err), 400);
    }
  } catch (error) {
    console.error("Linked account error:", error);
    return jsonError("Something went wrong", 500);
  }
}
