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

// Sirf ginti dekho (badhao nahi) — jaise "is email pe abhi tak kitne galat password aaye"
export async function rateCount(key: string, windowMs: number) {
  const bucket = `rl:${key}:${Math.floor(Date.now() / windowMs)}`;
  try {
    const rows = await db.$queryRaw<{ value: number }[]>`SELECT value FROM counters WHERE key = ${bucket}`;
    return Number(rows[0]?.value ?? 0);
  } catch (error) {
    console.error("Rate count DB error:", error);
    return 0;
  }
}

// Login: sirf GALAT password gine jaate hain — taaki koi doosra galat password daal daal ke asli owner ko bahar na rakh sake.
// Isi email + isi IP se 8 galat = 15 min ruko; sab IP mila ke 50 galat = 15 min ruko (bots ka jhund).
const LOGIN_WINDOW = 15 * 60_000;
export async function loginLocked(email: string, ip: string) {
  const [here, all] = await Promise.all([
    rateCount(`login:fail:${email}:${ip}`, LOGIN_WINDOW),
    rateCount(`login:fail:${email}`, LOGIN_WINDOW),
  ]);
  return here >= 8 || all >= 50;
}
export async function noteLoginFail(email: string, ip: string) {
  await Promise.all([rateLimit(`login:fail:${email}:${ip}`, 8, LOGIN_WINDOW), rateLimit(`login:fail:${email}`, 50, LOGIN_WINDOW)]);
}
