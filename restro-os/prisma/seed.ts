// Naye (online) database ka shuruaati data — plan + QR print items
// Chalao: npm run db:setup   (tables banata hai, phir ye script)
// Dobara chalane pe duplicate nahi banta
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();

async function main() {
  // Subscription plan
  const plan = await db.plan.upsert({
    where: { name: "starter" },
    update: {},
    create: {
      name: "starter",
      displayName: "Starter Plan",
      description: "QR Menu, Ordering, KOT, Billing, Dashboard",
      price: 999,
      duration: 30,
      sortOrder: 1,
    },
  });
  console.log(`Plan: ${plan.displayName} ₹${plan.price} / ${plan.duration} days`);

  // Printed QR items — rate Admin Panel se badal sakte ho
  if ((await db.qrProduct.count()) === 0) {
    await db.qrProduct.createMany({
      data: [
        { name: "Paper Sticker", description: "Waterproof sticker, 10 × 10 cm", price: 99, sortOrder: 1 },
        { name: "Acrylic Table Stand", description: "Standing acrylic stand, 10 × 15 cm", price: 199, sortOrder: 2 },
      ],
    });
    console.log("QR print items: Paper Sticker ₹99, Acrylic Table Stand ₹199");
  } else {
    console.log("QR print items already exist — skipped");
  }

  // Admin account — ADMIN_EMAIL wale user ko admin bana do (pehle /register se account banao)
  const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  if (adminEmail) {
    const res = await db.user.updateMany({ where: { email: adminEmail }, data: { isSaasAdmin: true } });
    console.log(res.count ? `Admin: ${adminEmail}` : `Admin: ${adminEmail} not registered yet — register it, then run this again`);
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
