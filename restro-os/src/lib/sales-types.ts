// Sales team ke 2 type aur unki terms — client aur server dono yahan se lete hain (yahan database nahi)

export const PARTNER_TYPES = ["CITY_PARTNER", "SALES_PARTNER"] as const;
export type PartnerType = (typeof PARTNER_TYPES)[number];

export const PARTNER_LABEL: Record<PartnerType, string> = {
  CITY_PARTNER: "City Sales Partner",
  SALES_PARTNER: "Sales Partner",
};

export const isPartnerType = (v: unknown): v is PartnerType => PARTNER_TYPES.includes(v as PartnerType);
export const partnerLabel = (v: string) => (isPartnerType(v) ? PARTNER_LABEL[v] : PARTNER_LABEL.SALES_PARTNER);

// City ka naam ek jaisa save ho ("  jaipur  city " → "jaipur city") — "ek city mein ek hi City Partner" ki jaanch isi pe
export const cleanCity = (v: string | null | undefined) => (v ?? "").trim().replace(/\s+/g, " ");

// Ek type ki terms — ank alag (panel mein table banti hai), baaki likhi hui terms alag
export interface PartnerTerms {
  // Pehle mahine ka target aur uske baad har mahine ka
  firstTarget: number;
  monthlyTarget: number;
  // Pehla mahina %, target se kam %, target pe %, lagataar 3 mahine target pe %
  firstPercent: number;
  belowPercent: number;
  targetPercent: number;
  topPercent: number;
  // Baaki terms — "- " se shuru line = point, baaki line = heading
  text: string;
}

export type SalesTerms = Record<PartnerType, PartnerTerms>;

const COMMON_TEXT = `What counts as a sale
- A business signs up with your partner code and makes its first payment for a plan.
- A free trial alone is not a sale.
- A monthly plan and a yearly plan each count as one sale. All four products count.
- If you complete fewer sales than the first month target, you get one more month at the same rate to reach it.
- The top rate starts after 3 months in a row at the monthly target. It continues in every month at the target.

Renewal commission
- When your client renews for the first time, you earn half of the rate at which you made that sale.
- Renewals do not count towards the monthly sales target.

Payout
- Months are counted from your date of appointment.
- Commission for a month is paid within 7 days after the month ends.
- Payment is by UPI or bank transfer to the account you gave us.
- Tax (TDS) is deducted where the law requires it.
- There is no joining fee and no deposit. There is no fixed salary.

Rules
- Tell clients only what the software really does. No false promises.
- Clients pay only inside the AADANT28 app. Never collect cash or take a payment into your own account.
- Do not offer a discount that the company has not approved.
- The client must sign up with your partner code for the sale to be linked to you.
- If a client's payment is refunded, the commission on that sale is taken back.`;

// Shuru ki terms — AADANT28 ke dono partner PDF (December 2026) se. Admin → Sales Team → Terms se badalti hain.
export const DEFAULT_SALES_TERMS: SalesTerms = {
  CITY_PARTNER: {
    firstTarget: 10,
    monthlyTarget: 15,
    firstPercent: 20,
    belowPercent: 25,
    targetPercent: 30,
    topPercent: 35,
    text: `${COMMON_TEXT}\n- You work in the city you are appointed for. Only one City Sales Partner is appointed in a city.`,
  },
  SALES_PARTNER: {
    firstTarget: 3,
    monthlyTarget: 5,
    firstPercent: 20,
    belowPercent: 25,
    targetPercent: 30,
    topPercent: 35,
    text: COMMON_TEXT,
  },
};
