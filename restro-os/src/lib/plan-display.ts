// Plan dikhane ka common logic — landing, /pricing aur dashboard Subscription page sab yahi use karte hain.
// Is file mein DB import mat karna (client component bhi import karta hai).

export type PlanBasic = { id: string; displayName: string; price: number; duration: number };

export type PlanOffer<T extends PlanBasic = PlanBasic> = T & {
  yearly: boolean;
  // Yearly plan: monthly ke hisaab se kitna banta, kitna bacha, mahine ka kitna padta
  fullPrice?: number;
  savePct?: number;
  saveAmount?: number;
  perMonth?: number;
};

export function periodLabel(days: number) {
  return days === 30 ? "month" : days >= 360 && days <= 366 ? "year" : `${days} days`;
}

// Discount apne aap — monthly plan (30 din) ki price × 12 se yearly ki tulna
export function withSavings<T extends PlanBasic>(plans: T[]): PlanOffer<T>[] {
  const monthly = plans.find((p) => p.duration === 30);
  return plans.map((p) => {
    const yearly = p.duration >= 360;
    if (!yearly || !monthly) return { ...p, yearly };
    const fullPrice = Math.round(monthly.price * 12);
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
    items: ["QR menu with photos", "Online ordering", "Counter & walk-in orders", "Live order alerts", "Order tracking for guests"],
  },
  {
    title: "Kitchen & billing",
    items: ["KOT screen & print", "GST billing", "UPI QR on bill", "Online payments", "Tables floor view"],
  },
  {
    title: "Owner",
    items: ["Dashboard", "Inventory & low-stock alerts", "Attendance & salary", "Staff logins & roles", "Customer records"],
  },
  {
    title: "Grow",
    items: ["Stamp card & rewards", "Google review & social buttons", "Printed QR cards", "Phone app"],
  },
];
