// Hotel ke tax & charges — owner Settings mein khud chune (room GST, extras GST, service charge).
// Sirf hisaab, koi DB nahi — server (computeBill) aur browser (check-out / booking page ka andaaza) dono yahi use karte hain.

export interface TaxSettings {
  roomGst: boolean;
  // null = sarkari slab (ek raat ₹7,500 tak 5%, upar 18%), warna yahi fixed %
  roomGstRate: number | null;
  servicePercent: number;
  // Service charge extra charges pe bhi (warna sirf room pe)
  serviceOnExtras: boolean;
  // Khana / laundry / minibar pe GST % (0 = nahi)
  extrasGstPercent: number;
  // true = staff ka daala amount GST ke saath; false = GST bill pe upar se
  extrasGstIncluded: boolean;
  // Advanced billing (AADANT28 admin chalu karta hai) — tariff + plan alag, amenities, SAC summary, B2B
  advanced: boolean;
  // Ek raat ka room tariff (GST ke saath) isse upar nahi; null = limit nahi
  roomTariffCap: number | null;
  // Meal plan wale hisse pe GST %
  planGstPercent: number;
}

// SAC codes — room, khana / meal plan
export const SAC_ROOM = "996311";
export const SAC_FOOD = "996331";

// db.restaurant select mein ye fields lo, phir readTax()
export const TAX_SELECT = {
  roomGstEnabled: true,
  roomGstRate: true,
  serviceChargePercent: true,
  serviceOnExtras: true,
  extrasGstPercent: true,
  extrasGstIncluded: true,
  advancedBilling: true,
  roomTariffCap: true,
  planGstPercent: true,
} as const;

type Num = { toString(): string } | number | null | undefined;
const num = (v: Num) => Number(v ?? 0) || 0;

export function readTax(r: {
  roomGstEnabled: boolean;
  roomGstRate: Num;
  serviceChargePercent: Num;
  serviceOnExtras: boolean;
  extrasGstPercent: Num;
  extrasGstIncluded: boolean;
  advancedBilling?: boolean;
  roomTariffCap?: Num;
  planGstPercent?: Num;
} | null | undefined): TaxSettings {
  return {
    roomGst: !!r?.roomGstEnabled,
    roomGstRate: r?.roomGstRate == null ? null : num(r.roomGstRate),
    servicePercent: num(r?.serviceChargePercent),
    serviceOnExtras: !!r?.serviceOnExtras,
    extrasGstPercent: num(r?.extrasGstPercent),
    extrasGstIncluded: r ? r.extrasGstIncluded : true,
    advanced: !!r?.advancedBilling,
    roomTariffCap: r?.roomTariffCap == null ? null : num(r.roomTariffCap),
    planGstPercent: r?.planGstPercent == null ? 5 : num(r.planGstPercent),
  };
}

export const NO_TAX: TaxSettings = readTax(null);

const money = (n: number) => Math.round(n * 100) / 100;

// Room rent GST % — slab (22 Sep 2025 se) ek raat ke taxable kiraye se
export function roomGstPercent(perNight: number, t: TaxSettings) {
  if (!t.roomGst) return 0;
  if (t.roomGstRate != null) return t.roomGstRate;
  return perNight > 7500 ? 18 : 5;
}

// Room ka hissa — discount ke baad ka kiraya → service charge → GST (service charge pe bhi wahi GST)
export function roomTax(taxable: number, nights: number, t: TaxSettings) {
  const servicePercent = t.servicePercent;
  const roomService = money((taxable * servicePercent) / 100);
  const base = taxable + roomService;
  const taxPercent = roomGstPercent(base / Math.max(1, nights), t);
  const taxAmount = money((base * taxPercent) / 100);
  return { servicePercent, roomService, taxPercent, taxAmount, roomTotal: money(base + taxAmount) };
}

// Extra charges ka hissa — GST andar ho toh pehle alag karo; service charge GST ke bina wali rakam pe
export function extrasTax(extraCharges: number, t: TaxSettings) {
  const extrasTaxPercent = t.extrasGstPercent;
  const extrasTaxIncluded = t.extrasGstIncluded;
  const extrasBase = extrasTaxIncluded ? money((extraCharges * 100) / (100 + extrasTaxPercent)) : extraCharges;
  const extrasService = t.serviceOnExtras ? money((extrasBase * t.servicePercent) / 100) : 0;
  const serviceTax = money((extrasService * extrasTaxPercent) / 100);
  const itemTax = extrasTaxIncluded ? money(extraCharges - extrasBase) : money((extrasBase * extrasTaxPercent) / 100);
  const extrasTax = money(itemTax + serviceTax);
  return { extrasBase, extrasService, extrasTaxPercent, extrasTax, extrasTaxIncluded, extrasTotal: money(extrasBase + extrasService + extrasTax) };
}

// Ek rakam ka hissa — GST andar ho toh pehle alag karo; service charge GST ke bina wali rakam pe.
// added = jo bill pe upar se judta hai (GST andar ho toh sirf service charge ka GST)
export function chargeParts(amount: number, percent: number, included: boolean, servicePercent: number) {
  const base = included ? money((amount * 100) / (100 + percent)) : amount;
  const service = money((base * servicePercent) / 100);
  const serviceTax = money((service * percent) / 100);
  const itemTax = included ? money(amount - base) : money((base * percent) / 100);
  const tax = money(itemTax + serviceTax);
  return { base, service, tax, added: included ? serviceTax : tax };
}

type ChargeIn = { amount: Num; gstPercent?: Num };

// Saare extra charges — jis charge ka apna GST % hai (amenity) woh apne rate se, baaki hotel ki setting se.
// Har rate ka jod ek saath (sab ek hi rate ke hon toh extrasTax() jaisa hi)
export function extrasOf(charges: ChargeIn[], t: TaxSettings) {
  const groups = new Map<number, number>();
  for (const c of charges) {
    const pct = c.gstPercent == null ? t.extrasGstPercent : num(c.gstPercent);
    groups.set(pct, money((groups.get(pct) ?? 0) + num(c.amount)));
  }
  const sp = t.serviceOnExtras ? t.servicePercent : 0;
  let extraCharges = 0, extrasBase = 0, extrasService = 0, extrasTax = 0, extrasTaxAdded = 0;
  for (const [pct, amount] of groups) {
    const p = chargeParts(amount, pct, t.extrasGstIncluded, sp);
    extraCharges += amount;
    extrasBase += p.base;
    extrasService += p.service;
    extrasTax += p.tax;
    extrasTaxAdded += p.added;
  }
  return {
    extraCharges: money(extraCharges),
    extrasBase: money(extrasBase),
    extrasService: money(extrasService),
    extrasTaxPercent: t.extrasGstPercent,
    extrasTax: money(extrasTax),
    extrasTaxAdded: money(extrasTaxAdded),
    extrasTaxIncluded: t.extrasGstIncluded,
    extrasTotal: money(extrasBase + extrasService + extrasTax),
  };
}

// Advanced billing — ek raat ka gross tariff (GST ke saath) do hisson mein: room tariff + meal plan.
// roomPart = room wala hissa (GST ke saath). Dono ka GST ke bina rate nikalta hai.
export function splitTariff(gross: number, roomPart: number, t: TaxSettings) {
  const roomIncl = Math.max(0, Math.min(roomPart, gross));
  const sf = 1 + t.servicePercent / 100;
  const from = (pct: number) => roomIncl / (sf * (1 + pct / 100));
  let rate: number;
  if (!t.roomGst) rate = roomIncl / sf;
  else if (t.roomGstRate != null) rate = from(t.roomGstRate);
  else {
    // Slab: GST ke bina ₹7,500 tak 5%, upar 18%
    rate = from(5);
    if (rate * sf > 7500) rate = Math.max(from(18), 7500 / sf + 0.01);
  }
  rate = money(rate);
  const roomGross = money(rate * sf * (1 + roomGstPercent(rate * sf, t) / 100));
  const planGross = money(Math.max(0, gross - roomGross));
  const planPerNight = money(planGross / (sf * (1 + t.planGstPercent / 100)));
  return { ratePerNight: rate, planPerNight, planTaxPercent: planPerNight > 0 ? t.planGstPercent : 0, roomGross, planGross };
}

// Ek raat ka gross (GST ke saath) — booking pe dikhane ke liye
export function grossPerNight(ratePerNight: number, planPerNight: number, planTaxPercent: number, t: TaxSettings) {
  const sf = 1 + t.servicePercent / 100;
  const roomGross = money(ratePerNight * sf * (1 + roomGstPercent(ratePerNight * sf, t) / 100));
  const planGross = money(planPerNight * sf * (1 + planTaxPercent / 100));
  return { roomGross, planGross, gross: money(roomGross + planGross) };
}

// Check-out pe booking.taxBreakup mein — purane bill (null) = na service charge, na extras GST
export interface SavedBreakup {
  servicePercent: number;
  roomService: number;
  extrasBase: number;
  extrasService: number;
  extrasTaxPercent: number;
  extrasTax: number;
  extrasTaxIncluded: boolean;
  // Advanced billing — meal plan wala hissa (purane bill mein 0) aur extras ka upar se juda GST
  planCharges: number;
  planService: number;
  planTaxPercent: number;
  planTax: number;
  extrasTaxAdded: number;
}

export function readBreakup(v: unknown, extraCharges: number): SavedBreakup {
  const o = (v && typeof v === "object" ? v : {}) as Partial<SavedBreakup>;
  const included = o.extrasTaxIncluded ?? true;
  return {
    planCharges: num(o.planCharges),
    planService: num(o.planService),
    planTaxPercent: num(o.planTaxPercent),
    planTax: num(o.planTax),
    // Purana bill: GST andar ho toh sirf service charge ka GST upar se juda tha
    extrasTaxAdded: o.extrasTaxAdded != null ? num(o.extrasTaxAdded) : included ? money((num(o.extrasService) * num(o.extrasTaxPercent)) / 100) : num(o.extrasTax),
    servicePercent: num(o.servicePercent),
    roomService: num(o.roomService),
    extrasBase: o.extrasBase == null ? extraCharges : num(o.extrasBase),
    extrasService: num(o.extrasService),
    extrasTaxPercent: num(o.extrasTaxPercent),
    extrasTax: num(o.extrasTax),
    extrasTaxIncluded: o.extrasTaxIncluded ?? true,
  };
}

// Bill pe GST ki lines (CGST + SGST aadha-aadha)
export const half = (n: number) => money(n / 2);

// Extras ka GST bill pe — andar wala (sirf dikhana) aur upar se juda (service charge ka + "upar se" setting)
export function extrasTaxLines(b: { extrasService: number; extrasTaxPercent: number; extrasTax: number; extrasTaxIncluded: boolean; extrasTaxAdded?: number }) {
  if (!b.extrasTaxIncluded) return { inside: 0, added: b.extrasTax };
  const added = b.extrasTaxAdded ?? money((b.extrasService * b.extrasTaxPercent) / 100);
  return { inside: money(b.extrasTax - added), added };
}
