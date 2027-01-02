// Advanced billing ka invoice — har rakam ki apni line (tariff, plan, amenities), uske neeche CGST / SGST, aur ant mein SAC-wise summary.
// Sirf hisaab, koi DB nahi. Rakam wahi jo computeBill / finalBill ne nikali (yahan dobara tax nahi lagta, sirf lines mein baant-te hain).
import type { Bill } from "@/lib/hotel";
import { SAC_FOOD, SAC_ROOM, chargeParts, half } from "@/lib/hotel/tax";

const money = (n: number) => Math.round(n * 100) / 100;
type Num = { toString(): string } | number | null | undefined;
const num = (v: Num) => Number(v ?? 0) || 0;

export interface InvLine {
  date: Date;
  ref?: string;
  sac?: string;
  text: string;
  debit: number;
  credit: number;
  // GST / service charge ki line — halki dikhti hai
  sub?: boolean;
}

export interface SacRow {
  sac: string;
  percent: number;
  taxable: number;
  cgst: number;
  sgst: number;
  tax: number;
}

export interface InvoiceBooking {
  checkIn: Date;
  mealPlan: string;
  charges: { description: string; amount: Num; sacCode?: string | null; gstPercent?: Num; createdAt: Date }[];
  payments: { amount: Num; method: string; note: string | null; createdAt: Date }[];
}

function gstLines(out: InvLine[], date: Date, tax: number, percent: number, tag: string, ref?: string) {
  if (tax <= 0) return;
  out.push({ date, ref, text: `CGST ${percent / 2}% - ${tag}`, debit: half(tax), credit: 0, sub: true });
  out.push({ date, ref, text: `SGST ${percent / 2}% - ${tag}`, debit: money(tax - half(tax)), credit: 0, sub: true });
}

function addSac(rows: Map<string, SacRow>, sac: string, percent: number, taxable: number, tax: number) {
  if (taxable <= 0 && tax <= 0) return;
  const key = `${sac}|${percent}`;
  const r = rows.get(key) ?? { sac, percent, taxable: 0, cgst: 0, sgst: 0, tax: 0 };
  r.taxable = money(r.taxable + taxable);
  r.cgst = money(r.cgst + half(tax));
  r.sgst = money(r.sgst + (tax - half(tax)));
  r.tax = money(r.tax + tax);
  rows.set(key, r);
}

// Ek booking ki lines + SAC rows (rows mein jodta hai — group bill mein sab rooms ek hi map mein)
export function invoiceLines(b: InvoiceBooking, bill: Bill, roomNo: string, rows: Map<string, SacRow>): InvLine[] {
  const out: InvLine[] = [];
  const tag = `(${roomNo})`;
  const d = b.checkIn;

  // Room tariff (extra bed ke saath); purana "har guest" wala meal plan isi tariff ka hissa
  out.push({ date: d, sac: SAC_ROOM, text: `Tariff - ${tag} × ${bill.nights} night${bill.nights === 1 ? "" : "s"}`, debit: money(bill.roomCharges - bill.mealCharges), credit: 0 });
  if (bill.mealCharges > 0) out.push({ date: d, sac: SAC_ROOM, text: `Meals with the room - ${tag}`, debit: bill.mealCharges, credit: 0 });
  if (bill.discount > 0) out.push({ date: d, text: `Discount - ${tag}`, debit: -bill.discount, credit: 0, sub: true });
  if (bill.roomService > 0) out.push({ date: d, text: `Service charge ${bill.servicePercent}% - ${tag}`, debit: bill.roomService, credit: 0, sub: true });
  gstLines(out, d, bill.taxAmount, bill.taxPercent, tag);
  addSac(rows, SAC_ROOM, bill.taxPercent, money(bill.taxable + bill.roomService), bill.taxAmount);

  // Meal plan wala hissa
  if (bill.planCharges > 0) {
    out.push({ date: d, sac: SAC_FOOD, text: `Plan${b.mealPlan && b.mealPlan !== "EP" ? ` ${b.mealPlan}` : ""} - ${tag} × ${bill.nights} night${bill.nights === 1 ? "" : "s"}`, debit: bill.planCharges, credit: 0 });
    if (bill.planService > 0) out.push({ date: d, text: `Service charge ${bill.servicePercent}% - ${tag}`, debit: bill.planService, credit: 0, sub: true });
    gstLines(out, d, bill.planTax, bill.planTaxPercent, tag);
    addSac(rows, SAC_FOOD, bill.planTaxPercent, money(bill.planCharges + bill.planService), bill.planTax);
  }

  // Extra charges — rate ke hisaab se group (computeBill jaisa), phir har charge mein baanto; aakhri charge mein paise ka farq
  const sp = bill.extrasService > 0 ? bill.servicePercent : 0;
  const groups = new Map<number, typeof b.charges>();
  for (const c of b.charges) {
    const pct = c.gstPercent == null ? bill.extrasTaxPercent : num(c.gstPercent);
    groups.set(pct, [...(groups.get(pct) ?? []), c]);
  }
  for (const [pct, list] of groups) {
    const whole = chargeParts(money(list.reduce((s, c) => s + num(c.amount), 0)), pct, bill.extrasTaxIncluded, sp);
    let base = 0, service = 0, tax = 0;
    list.forEach((c, i) => {
      let p = chargeParts(num(c.amount), pct, bill.extrasTaxIncluded, sp);
      if (i === list.length - 1) p = { ...p, base: money(whole.base - base), service: money(whole.service - service), tax: money(whole.tax - tax) };
      base += p.base;
      service += p.service;
      tax += p.tax;
      const sac = c.sacCode || undefined;
      out.push({ date: c.createdAt, sac, text: `${c.description} - ${tag}`, debit: p.base, credit: 0 });
      if (p.service > 0) out.push({ date: c.createdAt, text: `Service charge ${sp}% - ${tag}`, debit: p.service, credit: 0, sub: true });
      gstLines(out, c.createdAt, p.tax, pct, tag);
      addSac(rows, sac ?? "Other", pct, money(p.base + p.service), p.tax);
    });
  }

  for (const p of b.payments) {
    const a = num(p.amount);
    out.push({ date: p.createdAt, text: `${a < 0 ? "Refund" : p.note || "Payment"} · ${p.method} - ${tag}`, debit: 0, credit: a });
  }
  return out;
}

export const sacRows = (rows: Map<string, SacRow>) => Array.from(rows.values()).sort((a, b) => a.sac.localeCompare(b.sac) || a.percent - b.percent);

// ₹ ko shabdon mein (Indian ginti) — "Four Hundred and Fifty Eight"
const ONES = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
const two = (n: number) => (n < 20 ? ONES[n] : `${TENS[Math.floor(n / 10)]}${n % 10 ? ` ${ONES[n % 10]}` : ""}`);
const three = (n: number) => (n >= 100 ? `${ONES[Math.floor(n / 100)]} Hundred${n % 100 ? ` and ${two(n % 100)}` : ""}` : two(n));
function words(n: number): string {
  if (n === 0) return "Zero";
  const parts: string[] = [];
  const crore = Math.floor(n / 10000000);
  const lakh = Math.floor((n % 10000000) / 100000);
  const thousand = Math.floor((n % 100000) / 1000);
  const rest = n % 1000;
  if (crore) parts.push(`${words(crore)} Crore`);
  if (lakh) parts.push(`${two(lakh)} Lakh`);
  if (thousand) parts.push(`${two(thousand)} Thousand`);
  if (rest) parts.push(three(rest));
  return parts.join(" ");
}
export function rupeesInWords(amount: number) {
  const a = Math.abs(money(amount));
  const r = Math.floor(a);
  const p = Math.round((a - r) * 100);
  return `Rupees ${words(r)}${p ? ` and ${two(p)} Paise` : ""} Only`;
}
