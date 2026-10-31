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
}

// db.restaurant select mein ye fields lo, phir readTax()
export const TAX_SELECT = {
  roomGstEnabled: true,
  roomGstRate: true,
  serviceChargePercent: true,
  serviceOnExtras: true,
  extrasGstPercent: true,
  extrasGstIncluded: true,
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
} | null | undefined): TaxSettings {
  return {
    roomGst: !!r?.roomGstEnabled,
    roomGstRate: r?.roomGstRate == null ? null : num(r.roomGstRate),
    servicePercent: num(r?.serviceChargePercent),
    serviceOnExtras: !!r?.serviceOnExtras,
    extrasGstPercent: num(r?.extrasGstPercent),
    extrasGstIncluded: r ? r.extrasGstIncluded : true,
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

// Check-out pe booking.taxBreakup mein — purane bill (null) = na service charge, na extras GST
export interface SavedBreakup {
  servicePercent: number;
  roomService: number;
  extrasBase: number;
  extrasService: number;
  extrasTaxPercent: number;
  extrasTax: number;
  extrasTaxIncluded: boolean;
}

export function readBreakup(v: unknown, extraCharges: number): SavedBreakup {
  const o = (v && typeof v === "object" ? v : {}) as Partial<SavedBreakup>;
  return {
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
export function extrasTaxLines(b: { extrasService: number; extrasTaxPercent: number; extrasTax: number; extrasTaxIncluded: boolean }) {
  if (!b.extrasTaxIncluded) return { inside: 0, added: b.extrasTax };
  const added = money((b.extrasService * b.extrasTaxPercent) / 100);
  return { inside: money(b.extrasTax - added), added };
}
