import { Prisma } from "@prisma/client";

// Atomic counter — do order ek saath aaye toh bhi number duplicate nahi hoga
// Postgres ON CONFLICT row ko lock karta hai, isliye count+1 wala race khatam
export async function nextSeq(tx: Prisma.TransactionClient, key: string) {
  const rows = await tx.$queryRaw<{ value: number }[]>`
    INSERT INTO counters (key, value) VALUES (${key}, 1)
    ON CONFLICT (key) DO UPDATE SET value = counters.value + 1
    RETURNING value
  `;
  return Number(rows[0].value);
}
