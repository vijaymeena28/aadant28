// Plan dikhane ka common logic — landing, /pricing aur dashboard Subscription page sab yahi use karte hain.
// Is file mein DB import mat karna (client component bhi import karta hai).

export type PlanBasic = {
  id: string;
  displayName: string;
  // Abhi kitna lagega (offer chalu ho toh offer price)
  price: number;
  duration: number;
  // Offer / coupon ho toh asli price (kata hua dikhta hai) + label
  listPrice?: number;
  offerLabel?: string | null;
  offerEndsAt?: string | Date | null;
  // Admin ki likhi chhoti line aur features (khaali ho toh default)
  description?: string | null;
  features?: unknown;
};

export type PlanOffer<T extends PlanBasic = PlanBasic> = T & {
  yearly: boolean;
  // Yearly plan: monthly ke hisaab se kitna banta, kitna bacha, mahine ka kitna padta
  fullPrice?: number;
  savePct?: number;
  saveAmount?: number;
  perMonth?: number;
};

// Admin ke features — JSON array (string) hi maana jaata hai
export function planFeatureList(features: unknown): string[] {
  return Array.isArray(features) ? features.map(String).map((f) => f.trim()).filter(Boolean) : [];
}

export function periodLabel(days: number) {
  return days === 30 ? "month" : days >= 360 && days <= 366 ? "year" : `${days} days`;
}

// Discount apne aap — monthly plan (30 din) ki price × 12 se yearly ki tulna
export function withSavings<T extends PlanBasic>(plans: T[]): PlanOffer<T>[] {
  const monthly = plans.find((p) => p.duration === 30);
  return plans.map((p) => {
    const yearly = p.duration >= 360;
    if (!yearly || !monthly) return { ...p, yearly };
    // Tulna monthly ke asli price se — monthly pe offer chal raha ho toh bhi
    const fullPrice = Math.round((monthly.listPrice ?? monthly.price) * 12);
    const saveAmount = fullPrice - p.price;
    if (saveAmount <= 0) return { ...p, yearly };
    return {
      ...p,
      yearly,
      fullPrice,
      saveAmount,
      savePct: Math.round((saveAmount / fullPrice) * 100),
      perMonth: Math.round(p.price / 12),
    };
  });
}

// Pricing pe sirf naam — poora explanation landing ke Features section mein hai
export const FEATURE_GROUPS: { title: string; items: string[] }[] = [
  {
    title: "Ordering",
    items: [
      "QR menu with photos",
      "Hindi menu, spice marks & quick notes",
      "Online ordering",
      "Counter & walk-in orders",
      "Live order alerts",
      "Call waiter / water / bill",
      "Order tracking for guests",
    ],
  },
  {
    title: "Kitchen & billing",
    items: [
      "KOT screen & print",
      "Kitchen timer & voice alerts",
      "GST billing",
      "Bill on WhatsApp",
      "UPI QR on bill",
      "Online payments",
      "Tables floor view",
    ],
  },
  {
    title: "Owner",
    items: [
      "Dashboard",
      "Sales insights & daily report",
      "Prep forecast for tomorrow",
      "Inventory & low-stock alerts",
      "Attendance & salary",
      "Staff logins & roles",
      "Customer records",
    ],
  },
  {
    title: "Grow",
    items: [
      "Offers & Happy Hours",
      "Smart combos & upsells",
      "Membership levels",
      "Stamp card & rewards",
      "Win back customers on WhatsApp",
      "Google review & social buttons",
      "Printed QR cards",
      "Phone app",
    ],
  },
];
