// Ghante wala stay (hourly / short stay) — sirf hisaab, koi DB nahi. Server aur browser dono yahi use karte hain.
// Purani (raat wali) booking ka hisaab lib/hotel/index.ts mein hai — yeh usse alag hai.

// Owner har room type ke liye in ghanton ka rate rakhta hai (khaali = woh slab nahi)
export const HOURLY_SLABS = [3, 4, 6, 12] as const;

// { <roomTypeId>: { "3": 700, "4": 800, "6": 1200, "12": 1500 } }
export type HourlyRates = Record<string, Record<string, number>>;

const IST_MS = 5.5 * 3600_000;
const money = (n: number) => Math.round(n * 100) / 100;

// DB / form se aaya rates JSON saaf karo — sirf HOURLY_SLABS, sirf 0 ya usse zyada number
export function readRates(v: unknown): HourlyRates {
  const out: HourlyRates = {};
  if (!v || typeof v !== "object" || Array.isArray(v)) return out;
  for (const [typeId, slabs] of Object.entries(v as Record<string, unknown>)) {
    if (!slabs || typeof slabs !== "object" || Array.isArray(slabs)) continue;
    const row: Record<string, number> = {};
    for (const h of HOURLY_SLABS) {
      const raw = (slabs as Record<string, unknown>)[String(h)];
      if (raw === null || raw === undefined || raw === "") continue;
      const n = Number(raw);
      if (Number.isFinite(n) && n >= 0 && n <= 500000) row[String(h)] = money(n);
    }
    out[typeId] = row;
  }
  return out;
}

export interface SlabPick {
  // null = koi slab nahi bacha, poore din ka rate
  hours: number | null;
  rate: number;
  label: string;
}

// Itne ghante ka kiraya — sabse chhota slab jo itne ghante cover kare; koi nahi toh room type ka ek raat ka rate
export function slabFor(rates: HourlyRates, roomTypeId: string, fullDayRate: number, hours: number): SlabPick {
  const row = rates[roomTypeId] ?? {};
  for (const h of HOURLY_SLABS) {
    const r = row[String(h)];
    if (h >= hours && r != null) return { hours: h, rate: r, label: `${h}-hour rate` };
  }
  return { hours: null, rate: fullDayRate, label: "Full day rate" };
}

// Room type pe koi bhi slab hai?
export function hasSlabs(rates: HourlyRates, roomTypeId: string) {
  return Object.keys(rates[roomTypeId] ?? {}).length > 0;
}

export interface CheckoutCharge {
  rate: number;
  label: string;
  // Booked se zyada ruka, isliye bada slab laga
  longer: boolean;
  // Booked samay se kitne minute zyada (kam ruka toh 0)
  extraMinutes: number;
}

// Check-out pe kiraya — booked samay + chhoot (grace) se zyada ruka toh jitne ghante ruka uska slab
// (booked kiraye se zyada ho tab hi). Kam ruka toh booked kiraya hi.
export function checkoutCharge(
  stay: { hours: number; rate: number; roomTypeId: string },
  fullDayRate: number,
  stayedMinutes: number,
  graceMinutes: number,
  rates: HourlyRates
): CheckoutCharge {
  const extra = stayedMinutes - stay.hours * 60;
  if (extra > graceMinutes) {
    const need = Math.ceil((stayedMinutes - graceMinutes) / 60);
    const pick = slabFor(rates, stay.roomTypeId, fullDayRate, need);
    if (pick.rate > stay.rate) return { rate: pick.rate, label: `${pick.label} (stayed longer)`, longer: true, extraMinutes: extra };
  }
  return { rate: stay.rate, label: `Booked ${hoursLabel(stay.hours)}`, longer: false, extraMinutes: Math.max(0, extra) };
}

// ---- Samay (IST) — server UTC mein chal sakta hai, isliye khud ginti

// "2026-12-17" + "14:30" → us IST pal ka Date
export function istAt(day: string, hhmm: string) {
  return new Date(`${day}T${/^\d{2}:\d{2}$/.test(hhmm) ? hhmm : "12:00"}:00+05:30`);
}

// Pal ki IST date — "2026-12-17"
export function istDayKey(v: Date | string | number) {
  return new Date(new Date(v).getTime() + IST_MS).toISOString().slice(0, 10);
}

// Pal ka IST samay — "14:30"
export function istHHMM(v: Date | string | number) {
  return new Date(new Date(v).getTime() + IST_MS).toISOString().slice(11, 16);
}

// "2:30 PM"
export function istTime(v: Date | string | number) {
  const d = new Date(new Date(v).getTime() + IST_MS);
  const m = d.getUTCMinutes();
  let h = d.getUTCHours();
  const ap = h >= 12 ? "PM" : "AM";
  h = h % 12 || 12;
  return `${h}:${String(m).padStart(2, "0")} ${ap}`;
}

// "17 Dec"
export function istShortDay(v: Date | string | number) {
  const d = new Date(new Date(v).getTime() + IST_MS);
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
}

// "Today" / "Tomorrow" / "Fri, 18 Dec"
export function dayName(key: string, todayKey: string) {
  if (key === todayKey) return "Today";
  const t = new Date(`${todayKey}T00:00:00Z`);
  t.setUTCDate(t.getUTCDate() + 1);
  if (key === t.toISOString().slice(0, 10)) return "Tomorrow";
  t.setUTCDate(t.getUTCDate() - 2);
  if (key === t.toISOString().slice(0, 10)) return "Yesterday";
  return new Date(`${key}T00:00:00Z`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
}

export function hoursLabel(h: number) {
  return `${h} hour${h === 1 ? "" : "s"}`;
}

// 280 → "4 hr 40 min", 240 → "4 hours", 40 → "40 min"
export function durLabel(min: number) {
  const total = Math.max(0, Math.round(min));
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (!h) return `${m} min`;
  if (!m) return hoursLabel(h);
  return `${h} hr ${m} min`;
}
