// Bill ka counter wala paisa kis-kis tareeke se aaya — split (₹500 cash + ₹700 UPI) ya ek hi tareeka.
// Client (billing page) aur server (reports) dono use karte hain — yahan db import mat karna.

export const COUNTER_METHODS = ["CASH", "UPI", "CARD", "OTHER"] as const;
export type CounterMethod = (typeof COUNTER_METHODS)[number];
export type PayPart = { method: CounterMethod; amount: number };

export const PAY_SHORT: Record<string, string> = { CASH: "Cash", UPI: "UPI", CARD: "Card", OTHER: "Other", ONLINE: "Online" };

const round2 = (n: number) => Math.round(n * 100) / 100;

type InvoiceLike = { total: unknown; paidOnline?: unknown; paymentMethod: string | null; payments?: unknown };

// Counter pe liye paise ke hisse (online wala alag — paidOnline). Purane bill: poora paymentMethod se
export function counterParts(inv: InvoiceLike): { method: string; amount: number }[] {
  if (Array.isArray(inv.payments) && inv.payments.length > 0) {
    return (inv.payments as PayPart[]).map((p) => ({ method: String(p.method), amount: Number(p.amount) || 0 }));
  }
  const rest = round2(Number(inv.total) - Number(inv.paidOnline ?? 0));
  return rest > 0 ? [{ method: inv.paymentMethod ?? "OTHER", amount: rest }] : [];
}

// "Cash ₹500 + UPI ₹700" — split na ho toh sirf tareeke ka naam
export function paymentLabel(inv: InvoiceLike): string {
  const parts = counterParts(inv);
  if (parts.length <= 1) return PAY_SHORT[inv.paymentMethod ?? ""] ?? inv.paymentMethod ?? "—";
  return parts.map((p) => `${PAY_SHORT[p.method] ?? p.method} ₹${p.amount.toFixed(0)}`).join(" + ");
}

// Sabse bada hissa — purane reports / filters ke liye invoice ka paymentMethod
export function mainMethod(parts: PayPart[]): CounterMethod {
  return parts.reduce((best, p) => (p.amount > best.amount ? p : best), parts[0]).method;
}

// Barabar baanto — paise ki rounding aakhri hisse mein (₹1000 / 3 = 333.33, 333.33, 333.34)
export function splitEqually(total: number, people: number): number[] {
  const n = Math.max(1, Math.floor(people));
  const each = Math.floor((total / n) * 100) / 100;
  const out = Array.from({ length: n }, () => each);
  out[n - 1] = round2(total - each * (n - 1));
  return out;
}
