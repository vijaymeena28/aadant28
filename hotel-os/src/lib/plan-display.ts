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
// Hotel plan mein kya-kya milta hai
export const FEATURE_GROUPS: { title: string; items: string[] }[] = [
  {
    title: "Front desk",
    items: ["Live room board", "Walk-in & advance bookings", "No double booking", "Fast check-in with ID proof", "Returning guest auto-fill"],
  },
  {
    title: "Billing",
    items: ["GST bill at check-out (5% / 18%)", "Advance & part payments", "Food, laundry & other charges", "Refunds", "Print / PDF bill"],
  },
  {
    title: "Rooms",
    items: ["Room types & rates", "Extra bed pricing", "Housekeeping status", "Maintenance notes", "Multiple properties"],
  },
  {
    title: "Team",
    items: ["Staff logins & roles", "Front desk & housekeeping roles", "Attendance & salary", "Phone app"],
  },
];
