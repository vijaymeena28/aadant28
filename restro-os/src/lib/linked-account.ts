import { db } from "@/lib/db";
import { platformClient } from "@/lib/payments";

// AADANT28 Route linked account ka latest status Razorpay se lo aur DB mein save karo
// Route product "activated" hone ke baad hi us restaurant ko payment transfer ho sakta hai
export async function refreshLinkedAccountStatus(restaurantId: string) {
  const settings = await db.paymentSettings.findUnique({ where: { restaurantId } });
  if (!settings?.linkedAccountId || !settings.linkedProductId) return settings;

  const product = await platformClient().products.fetch(settings.linkedAccountId, settings.linkedProductId);
  const status = String(product.activation_status || "unknown");

  return db.paymentSettings.update({
    where: { restaurantId },
    data: {
      linkedAccountStatus: status,
      // Account activated nahi raha toh platform payments band
      ...(status !== "activated" ? { platformEnabled: false } : {}),
    },
  });
}
