import { db } from "@/lib/db";

// Restaurant ki apni website ("My Website") pehle sirf chune hue restaurants mein — jis restaurant ka OWNER is list mein
// hai wahin dikhti hai. SITE_PREVIEW_EMAILS="a@x.com,b@y.com" (Vercel env). Khaali = sirf hamara test account. "*" = sab.
const DEFAULT_EMAILS = "test@cafora28.com";

function previewEmails() {
  return (process.env.SITE_PREVIEW_EMAILS || DEFAULT_EMAILS)
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

// Owner roz nahi badalta — 5 minute yaad rakho
const TTL_MS = 5 * 60_000;
const cache = new Map<string, { on: boolean; until: number }>();

export async function sitePreview(restaurantId: string) {
  const list = previewEmails();
  if (list.includes("*")) return true;
  const hit = cache.get(restaurantId);
  if (hit && hit.until > Date.now()) return hit.on;
  const owner = await db.restaurantUser.findFirst({
    where: { restaurantId, role: "OWNER", isActive: true, user: { email: { in: list, mode: "insensitive" } } },
    select: { id: true },
  });
  if (cache.size > 5000) cache.clear();
  cache.set(restaurantId, { on: !!owner, until: Date.now() + TTL_MS });
  return !!owner;
}
