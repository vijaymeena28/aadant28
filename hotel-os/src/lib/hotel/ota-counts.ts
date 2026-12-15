import { Prisma } from "@prisma/client";
import { after } from "next/server";
import { db } from "@/lib/db";
import { notifyHotel } from "@/lib/push";
import { ACTIVE_BOOKING, BLOCK_BUSY, addDays, dateKey, parseDateKey, today } from "@/lib/hotel";
import { OTA_SITE_LABEL, SOURCE_SITE, isOtaCountSite, type OtaCountSite } from "@/lib/hotel/ota-sites";

// OTA par room ki ginti haath se (bina channel manager). Hotel Booking.com / MMT pe asli ginti rakhta hai (Deluxe 30).
// Yahan room bhare ya khaali ho toh app batata hai "site pe ab ye number karo" — hamesha poora number (12 karo), +1/−1 nahi,
// taaki site ne khud kuch badla ho tab bhi staff ka daala number sahi baithe.

type Tx = Prisma.TransactionClient | typeof db;

const DAY_MS = 86_400_000;
// Itne din ke andar ka badlav — phone pe alert
const URGENT_DAYS = 7;
export const COUNT_DAYS = [30, 60, 90] as const;
export const MAX_KEEP_BACK = 5;

// Site pe "aage ke saare din" wali ginti jo staff ne daal di — { BOOKING_COM: { <roomTypeId>: 30 } }
export type Bases = Partial<Record<OtaCountSite, Record<string, number>>>;

export function readBases(v: unknown): Bases {
  const out: Bases = {};
  if (!v || typeof v !== "object" || Array.isArray(v)) return out;
  for (const [site, m] of Object.entries(v as Record<string, unknown>)) {
    if (!isOtaCountSite(site) || !m || typeof m !== "object" || Array.isArray(m)) continue;
    const per: Record<string, number> = {};
    for (const [k, n] of Object.entries(m as Record<string, unknown>)) {
      if (typeof n === "number" && Number.isInteger(n) && n >= 0) per[k] = n;
    }
    out[site] = per;
  }
  return out;
}

export interface TypeCounts {
  id: string;
  name: string;
  rooms: number;
  // Koi booking na ho toh site pe kitne (rooms − bacha kar rakhe)
  base: number;
  // Aaj se har raat — site pe kitne dikhne chahiye
  targets: number[];
}

// Har room type ki agle `days` raaton ki ginti: khaali room − bacha kar rakhe (kam se kam 0)
export async function roomTargets(outletId: string, keepBack: number, days: number, tx: Tx = db) {
  const start = today();
  const end = addDays(start, days);
  const types = await tx.roomType.findMany({
    where: { outletId, isActive: true },
    select: { id: true, name: true },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
  });
  const rooms = await tx.room.findMany({
    where: { outletId, isActive: true, roomTypeId: { in: types.map((t) => t.id) } },
    select: { id: true, roomTypeId: true, status: true },
  });
  const roomIds = rooms.map((r) => r.id);
  const bookings = await tx.booking.findMany({
    where: {
      outletId,
      roomId: { in: roomIds },
      status: { in: [...ACTIVE_BOOKING] },
      OR: [{ checkIn: { lt: end }, checkOut: { gt: start } }, { status: "CHECKED_IN" }],
    },
    select: { roomId: true, checkIn: true, checkOut: true, status: true },
  });
  // Airbnb / Booking.com (calendar link) se aayi bookings bhi room rokti hain
  const blocks = await tx.externalBlock.findMany({
    where: { roomId: { in: roomIds }, start: { lt: end }, end: { gt: start }, ...BLOCK_BUSY },
    select: { roomId: true, start: true, end: true },
  });

  const idx = (d: Date) => Math.round((d.getTime() - start.getTime()) / DAY_MS);
  const busy = new Map<string, Uint8Array>();
  const mark = (roomId: string, from: Date, to: Date) => {
    const a = Math.max(0, idx(from));
    const b = Math.min(days, idx(to));
    if (b <= a) return;
    let f = busy.get(roomId);
    if (!f) busy.set(roomId, (f = new Uint8Array(days)));
    f.fill(1, a, b);
  };
  const tonight = addDays(start, 1);
  for (const b of bookings) {
    mark(b.roomId, b.checkIn, b.checkOut);
    // Ruka hua guest jiski check-out date nikal gayi (abhi gaya nahi) — aaj ki raat bhi uski
    if (b.status === "CHECKED_IN" && b.checkOut <= start) mark(b.roomId, start, tonight);
  }
  for (const x of blocks) mark(x.roomId, x.start, x.end);
  // Repair wala room aaj nahi de sakte (aage tak theek ho jaayega — isliye sirf aaj)
  for (const r of rooms) if (r.status === "MAINTENANCE") mark(r.id, start, tonight);

  const out: TypeCounts[] = [];
  for (const t of types) {
    const mine = rooms.filter((r) => r.roomTypeId === t.id);
    if (!mine.length) continue;
    const targets: number[] = [];
    for (let i = 0; i < days; i++) {
      const taken = mine.reduce((s, r) => s + (busy.get(r.id)?.[i] ?? 0), 0);
      targets.push(Math.max(0, mine.length - taken - keepBack));
    }
    out.push({ id: t.id, name: t.name, rooms: mine.length, base: Math.max(0, mine.length - keepBack), targets });
  }
  return { start, days, types: out };
}

// "Aage ke saare din" wali ginti — pehli baar, ya room jude / hate
export interface BaseItem {
  roomTypeId: string;
  type: string;
  count: number;
  // Pehle site pe kya daala tha (null = abhi tak nahi)
  was: number | null;
}
// In raaton (from se to tak, dono shaamil) site pe `count` karo
export interface RangeItem {
  roomTypeId: string;
  type: string;
  from: string;
  to: string;
  count: number;
  was: number;
}
export interface SitePending {
  site: OtaCountSite;
  label: string;
  // Kabhi "aage ke saare din" wali ginti daali hai? (nahi = pehli baar ki setup)
  setUp: boolean;
  base: BaseItem[];
  items: RangeItem[];
}

type SettingLike = { sites: string[]; keepBack: number; days: number; bases: unknown };

// Har site pe kya badalna baaki hai
export async function pendingFor(outletId: string, s: SettingLike, tx: Tx = db) {
  const t = await roomTargets(outletId, s.keepBack, s.days, tx);
  const sites = s.sites.filter(isOtaCountSite);
  const end = addDays(t.start, t.days);
  const rows = sites.length
    ? await tx.otaCount.findMany({
        where: { outletId, site: { in: sites }, date: { gte: t.start, lt: end } },
        select: { site: true, roomTypeId: true, date: true, count: true },
      })
    : [];
  const have = new Map(rows.map((r) => [`${r.site}|${r.roomTypeId}|${dateKey(r.date)}`, r.count]));
  const bases = readBases(s.bases);
  const keys = Array.from({ length: t.days }, (_, i) => dateKey(addDays(t.start, i)));

  const out: SitePending[] = sites.map((site) => {
    const confirmed = bases[site] ?? {};
    const base: BaseItem[] = t.types
      .filter((x) => confirmed[x.id] !== x.base)
      .map((x) => ({ roomTypeId: x.id, type: x.name, count: x.base, was: confirmed[x.id] ?? null }));
    const items: RangeItem[] = [];
    for (const x of t.types) {
      let open: RangeItem | null = null;
      for (let i = 0; i < t.days; i++) {
        // Site pe abhi: is din ki alag ginti, warna "aage ke saare din" wali (woh badalni ho toh upar wala kaam)
        const now = have.get(`${site}|${x.id}|${keys[i]}`) ?? x.base;
        const want = x.targets[i];
        if (now === want) {
          open = null;
          continue;
        }
        if (open && open.count === want && open.was === now) {
          open.to = keys[i];
          continue;
        }
        open = { roomTypeId: x.id, type: x.name, from: keys[i], to: keys[i], count: want, was: now };
        items.push(open);
      }
    }
    items.sort((a, b) => a.from.localeCompare(b.from) || a.type.localeCompare(b.type));
    return { site, label: OTA_SITE_LABEL[site], setUp: Object.keys(confirmed).length > 0, base, items };
  });
  return { start: t.start, days: t.days, types: t.types, sites: out };
}

export const pendingCount = (sites: SitePending[]) => sites.reduce((n, x) => n + x.base.length + x.items.length, 0);

// Ek type ki raatein [from, to) — site pe ye ginti; base ke barabar wali row nahi rakhte (base hi maana jaata hai)
async function writeNights(tx: Prisma.TransactionClient, outletId: string, site: OtaCountSite, roomTypeId: string, from: Date, to: Date, counts: number[], base: number) {
  await tx.otaCount.deleteMany({ where: { outletId, site, roomTypeId, date: { gte: from, lt: to } } });
  const data = counts
    .map((count, i) => ({ outletId, site, roomTypeId, date: addDays(from, i), count }))
    .filter((x) => x.count !== base);
  if (data.length) await tx.otaCount.createMany({ data });
}

async function typeBase(tx: Prisma.TransactionClient, outletId: string, roomTypeId: string, keepBack: number) {
  const n = await tx.room.count({ where: { outletId, roomTypeId, isActive: true } });
  return Math.max(0, n - keepBack);
}

export interface DoneInput {
  base: { roomTypeId: string; count: number }[];
  items: { roomTypeId: string; from: string; to: string; count: number }[];
}

// Staff ne site pe number daal diya — wahi likho jo unhone dekha tha (beech mein badla ho toh naya kaam phir dikhega)
export async function markDone(outletId: string, site: OtaCountSite, input: DoneInput) {
  const now = today();
  await db.$transaction(async (tx) => {
    const s = await tx.otaCountSetting.findUnique({ where: { outletId } });
    if (!s?.enabled || !s.sites.includes(site)) throw new Error("not-enabled");
    const typeIds = new Set((await tx.roomType.findMany({ where: { outletId }, select: { id: true } })).map((t) => t.id));

    if (input.base.length) {
      const bases = readBases(s.bases);
      const mine = { ...(bases[site] ?? {}) };
      for (const b of input.base) if (typeIds.has(b.roomTypeId)) mine[b.roomTypeId] = b.count;
      await tx.otaCountSetting.update({ where: { outletId }, data: { bases: { ...bases, [site]: mine } } });
    }

    const baseOf = new Map<string, number>();
    for (const it of input.items) {
      if (!typeIds.has(it.roomTypeId)) continue;
      const from0 = parseDateKey(it.from);
      const last = parseDateKey(it.to);
      if (!from0 || !last || last < from0) continue;
      // Beeti raatein chhodo; aage zyada se zyada 120 din (list 90 din tak ki hi hoti hai)
      const from = from0 < now ? now : from0;
      const to = new Date(Math.min(addDays(last, 1).getTime(), addDays(now, 120).getTime()));
      if (to <= from) continue;
      if (!baseOf.has(it.roomTypeId)) baseOf.set(it.roomTypeId, await typeBase(tx, outletId, it.roomTypeId, s.keepBack));
      const nights = Math.round((to.getTime() - from.getTime()) / DAY_MS);
      await writeNights(tx, outletId, site, it.roomTypeId, from, to, Array(nights).fill(it.count), baseOf.get(it.roomTypeId)!);
    }
  });
}

// Site ne khud room becha (booking ka source wahi site) — site pe ginti site ne khud ghata di, hum bhi waise hi ghatayein
// taaki staff ko dobara na kahein. Cancel hua toh site ne room wapas khola (+1). Doosri sites ko phir bhi batayenge.
export async function siteChangedItself(tx: Prisma.TransactionClient, outletId: string, source: string, roomTypeId: string, checkIn: Date, checkOut: Date, delta: 1 | -1) {
  const site = SOURCE_SITE[source];
  if (!site) return;
  const s = await tx.otaCountSetting.findUnique({ where: { outletId }, select: { enabled: true, sites: true, keepBack: true } });
  if (!s?.enabled || !s.sites.includes(site)) return;
  const now = today();
  const from = checkIn < now ? now : checkIn;
  if (checkOut <= from) return;
  const base = await typeBase(tx, outletId, roomTypeId, s.keepBack);
  const rows = await tx.otaCount.findMany({ where: { outletId, site, roomTypeId, date: { gte: from, lt: checkOut } }, select: { date: true, count: true } });
  const have = new Map(rows.map((r) => [dateKey(r.date), r.count]));
  const nights = Math.round((checkOut.getTime() - from.getTime()) / DAY_MS);
  const counts = Array.from({ length: nights }, (_, i) => {
    const cur = have.get(dateKey(addDays(from, i))) ?? base;
    return Math.min(base, Math.max(0, cur + delta));
  });
  await writeNights(tx, outletId, site, roomTypeId, from, checkOut, counts, base);
}

const shortKey = (key: string) => new Date(`${key}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
const rangeText = (it: { from: string; to: string }) => (it.from === it.to ? shortKey(it.from) : `${shortKey(it.from)} to ${shortKey(it.to)}`);

// Ginti dobara — badge ke liye kitne kaam baaki, aur agle 7 din mein naya badlav ho toh front desk ke phone pe alert
export async function checkOtaCounts(outletId: string) {
  const s = await db.otaCountSetting.findUnique({ where: { outletId } });
  if (!s) return null;
  if (!s.enabled || !s.sites.length) {
    if (s.pending || s.alerted.length) await db.otaCountSetting.update({ where: { outletId }, data: { pending: 0, alerted: [], checkedAt: new Date() } });
    return null;
  }
  const p = await pendingFor(outletId, s);
  const soon = dateKey(addDays(p.start, URGENT_DAYS));

  const urgent: { keys: string[]; label: string; type: string; text: string; zero: boolean }[] = [];
  for (const site of p.sites) {
    // Pehli baar ki setup ka alert nahi — jisne chalu kiya woh saamne hi hai
    if (!site.setUp) continue;
    for (const b of site.base) {
      urgent.push({ keys: [`${site.site}|${b.roomTypeId}|base|${b.count}`], label: site.label, type: b.type, text: `${b.type}, all future dates: set ${b.count}`, zero: false });
    }
    for (const it of site.items) {
      if (it.from >= soon) continue;
      const keys: string[] = [];
      for (let d = parseDateKey(it.from)!; dateKey(d) <= it.to && dateKey(d) < soon; d = addDays(d, 1)) keys.push(`${site.site}|${it.roomTypeId}|${dateKey(d)}|${it.count}`);
      const what = it.count === 0 ? "close it (0)" : `set ${it.count}`;
      urgent.push({ keys, label: site.label, type: it.type, text: `${it.type}, ${rangeText(it)}: ${what}`, zero: it.count === 0 });
    }
  }

  const seen = new Set(s.alerted);
  const fresh = urgent.filter((u) => u.keys.some((k) => !seen.has(k)));
  if (fresh.length) {
    const zero = fresh.find((f) => f.zero);
    const first = zero ?? fresh[0];
    await notifyHotel(
      s.restaurantId,
      {
        title: zero ? `Close ${zero.type} on ${zero.label}` : `Update room count on ${first.label}`,
        body: fresh.length > 1 ? `${first.text} · and ${fresh.length - 1} more` : first.text,
        url: "/hotel/dashboard",
        tag: `ota-counts-${outletId}`,
      },
      "frontdesk",
      outletId
    ).catch((e) => console.error("OTA room count alert error:", e));
  }
  // Kuch badla na ho toh likhna nahi (Room board har minute poochta hai)
  const pending = pendingCount(p.sites);
  const alerted = urgent.flatMap((u) => u.keys);
  const same = pending === s.pending && alerted.length === s.alerted.length && alerted.every((k, i) => k === s.alerted[i]);
  if (!same || !s.checkedAt || Date.now() - s.checkedAt.getTime() > 10 * 60_000) {
    await db.otaCountSetting.update({ where: { outletId }, data: { pending, alerted, checkedAt: new Date() } });
  }
  return p;
}

// Booking bani / badli / cancel — jawab ke baad ginti dobara (jawab der se na jaaye)
export function otaCountsChanged(outletId: string) {
  const task = () =>
    checkOtaCounts(outletId)
      .then(() => {})
      .catch((e) => console.error("OTA room count check error:", e));
  try {
    after(task);
  } catch {
    void task();
  }
}
