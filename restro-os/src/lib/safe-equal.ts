import { createHash, timingSafeEqual } from "crypto";

// Secret milana (cron wagairah) — har baar barabar samay lagta hai, taaki jawab ke time se ek-ek akshar andaza na lage
export function safeEqual(given: string | null | undefined, secret: string) {
  if (!given) return false;
  const a = createHash("sha256").update(given).digest();
  const b = createHash("sha256").update(secret).digest();
  return timingSafeEqual(a, b);
}
