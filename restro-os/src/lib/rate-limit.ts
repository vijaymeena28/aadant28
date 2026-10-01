import { db } from "@/lib/db";

// Rate limiter — spam orders / login brute-force rokne ke liye.
// Vercel pe har request alag instance pe ja sakti hai, isliye count Postgres (counters table) mein:
// har window ka apna key, atomic +1. Purane "rl:" keys roz raat cron saaf karta hai.
// DB fail ho toh memory wala fallback — request block nahi hoti.

const buckets = new Map<string, number[]>();

function memoryLimit(key: string, limit: number, windowMs: number) {
  const now = Date.now();
  const hits = (buckets.get(key) || []).filter((t) => now - t < windowMs);

  if (hits.length >= limit) {
    buckets.set(key, hits);
    return false;
  }

  hits.push(now);
  buckets.set(key, hits);

  // Memory saaf rakho
  if (buckets.size > 10000) {
    buckets.forEach((times, k) => {
      if (times.every((t) => now - t >= windowMs)) buckets.delete(k);
    });
  }

  return true;
}

export async function rateLimit(key: string, limit: number, windowMs: number) {
  const window = Math.floor(Date.now() / windowMs);
  const bucket = `rl:${key}:${window}`;
  try {
    const rows = await db.$queryRaw<{ value: number }[]>`
      INSERT INTO counters (key, value) VALUES (${bucket}, 1)
      ON CONFLICT (key) DO UPDATE SET value = counters.value + 1
      RETURNING value
    `;
    return Number(rows[0].value) <= limit;
  } catch (error) {
    console.error("Rate limit DB error:", error);
    return memoryLimit(key, limit, windowMs);
  }
}

export function clientIp(request: Request) {
  const forwarded = request.headers.get("x-forwarded-for");
  return forwarded?.split(",")[0].trim() || request.headers.get("x-real-ip") || "unknown";
}
