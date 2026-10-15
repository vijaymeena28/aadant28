import { Prisma } from "@prisma/client";

// Ek table pe ek waqt mein ek hi transaction — order banana aur bill settle karna
// aapas mein takraayein nahi (duplicate session / bina bill ka order).
// Transaction khatam hote hi lock apne aap chhoot jaata hai.
export async function lockTable(tx: Prisma.TransactionClient, tableId: string) {
  await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtext(${`table:${tableId}`}))`;
}
