import { z } from "zod";
import { db } from "@/lib/db";
import { DEFAULT_SALES_TERMS, PARTNER_TYPES, type PartnerTerms, type SalesTerms } from "@/lib/sales-types";

// Sales team ki terms — site_settings mein ek JSON ("sales_terms"). Admin badalta hai, sales person ke panel
// aur join form mein turant dikhti hain. Ye sirf dikhane ke liye hain — commission ka hisaab har sales person
// ke apne % se hota hai (lib/sales.ts).

const KEY = "sales_terms";

const percent = z.coerce.number().min(0, "Commission % cannot be negative").max(100, "Commission % can be at most 100");
const target = z.coerce.number().int("Target should be a whole number").min(0, "Target cannot be negative").max(1000);

export const partnerTermsSchema = z.object({
  firstTarget: target,
  monthlyTarget: target,
  firstPercent: percent,
  belowPercent: percent,
  targetPercent: percent,
  topPercent: percent,
  text: z.string().trim().max(8000, "The terms are too long (8,000 letters at most)"),
});

export const salesTermsSchema = z.object({
  CITY_PARTNER: partnerTermsSchema,
  SALES_PARTNER: partnerTermsSchema,
});

export async function getSalesTerms(): Promise<SalesTerms> {
  try {
    const row = await db.siteSetting.findUnique({ where: { key: KEY } });
    if (!row) return DEFAULT_SALES_TERMS;
    const saved = JSON.parse(row.value) as Partial<Record<string, unknown>>;
    const out = {} as SalesTerms;
    for (const t of PARTNER_TYPES) {
      const parsed = partnerTermsSchema.safeParse(saved?.[t]);
      out[t] = parsed.success ? (parsed.data as PartnerTerms) : DEFAULT_SALES_TERMS[t];
    }
    return out;
  } catch (error) {
    console.error("Sales terms load failed:", error);
    return DEFAULT_SALES_TERMS;
  }
}

export async function saveSalesTerms(terms: SalesTerms) {
  const value = JSON.stringify(terms);
  await db.siteSetting.upsert({ where: { key: KEY }, create: { key: KEY, value }, update: { value } });
}
