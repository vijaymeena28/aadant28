import { db } from "@/lib/db";
import { lookup } from "dns/promises";
import { isIP } from "net";
import { addDays, dateKey, parseDateKey, today } from "@/lib/hotel";
import { notifyHotel } from "@/lib/push";

// iCal (.ics) — Airbnb / Booking.com / Agoda calendar sync.
// Export: hamari bookings OTA ko (room ka link). Import: OTA ki bookings yahan ExternalBlock (room us din khaali nahi).

const ymd = (d: Date) => dateKey(d).replace(/-/g, "");
const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");

export function buildIcs(name: string, events: { uid: string; start: Date; end: Date; summary: string }[]) {
  const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//AADANT28//Hotel//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", `X-WR-CALNAME:${esc(name)}`];
  for (const e of events) {
    lines.push("BEGIN:VEVENT", `UID:${e.uid}`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${ymd(e.start)}`, `DTEND;VALUE=DATE:${ymd(e.end)}`, `SUMMARY:${esc(e.summary)}`, "END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return lines.join("\r\n") + "\r\n";
}

// "20261010" / "20261010T140000Z" / "2026-10-10" → din (UTC midnight)
function icsDate(v: string) {
  const m = v.trim().match(/^(\d{4})-?(\d{2})-?(\d{2})/);
  return m ? parseDateKey(`${m[1]}-${m[2]}-${m[3]}`) : null;
}

export function parseIcs(text: string) {
  // Lambi line agli line mein (space / tab se shuru) — jodo
  const unfolded = text.replace(/\r?\n[ \t]/g, "");
  const out: { uid: string; start: Date; end: Date; summary: string | null }[] = [];
  for (const block of unfolded.split("BEGIN:VEVENT").slice(1)) {
    const body = block.split("END:VEVENT")[0];
    const field = (name: string) => {
      const m = body.match(new RegExp(`^${name}(?:;[^:\\r\\n]*)?:(.*)$`, "m"));
      return m ? m[1].trim() : null;
    };
    const start = icsDate(field("DTSTART") ?? "");
    let end = icsDate(field("DTEND") ?? "");
    if (!start) continue;
    if (!end || end <= start) end = addDays(start, 1);
    const uid = field("UID") || `${ymd(start)}-${ymd(end)}`;
    out.push({ uid: uid.slice(0, 200), start, end, summary: field("SUMMARY")?.slice(0, 120) ?? null });
  }
  return out;
}

// Calendar link sirf bahar ki (public) site ka — andar ke address (localhost, 10.x, 192.168.x, cloud metadata) pe server
// se request na jaaye. Redirect bhi har kadam pe dobara jaancho.
function privateIp(ip: string) {
  const v4 = ip.startsWith("::ffff:") ? ip.slice(7) : ip;
  if (isIP(v4) === 4) {
    const [a, b] = v4.split(".").map(Number);
    return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || a >= 224;
  }
  const x = ip.toLowerCase();
  return x === "::" || x === "::1" || x.startsWith("fc") || x.startsWith("fd") || x.startsWith("fe8") || x.startsWith("fe9") || x.startsWith("fea") || x.startsWith("feb");
}

async function assertPublicUrl(raw: string) {
  const u = new URL(raw);
  if (u.protocol !== "https:" && u.protocol !== "http:") throw new Error("Link must start with https://");
  // IPv6 link mein [::1] jaisa aata hai — brackets hatao
  const host = u.hostname.replace(/^\[|\]$/g, "");
  const addrs = isIP(host) ? [{ address: host }] : await lookup(host, { all: true }).catch(() => []);
  if (!addrs.length) throw new Error("This calendar link could not be found");
  if (addrs.some((a) => privateIp(a.address))) throw new Error("This calendar link is not allowed");
}

async function fetchCalendar(url: string) {
  let current = url;
  for (let i = 0; i < 4; i++) {
    await assertPublicUrl(current);
    const res = await fetch(current, { headers: { "User-Agent": "AADANT28-Hotel/1.0" }, signal: AbortSignal.timeout(15000), cache: "no-store", redirect: "manual" });
    const next = res.status >= 300 && res.status < 400 ? res.headers.get("location") : null;
    if (!next) return res;
    current = new URL(next, current).toString();
  }
  throw new Error("The link redirected too many times");
}

// Lagatar itni baar fail ho toh owner ko alert
const ALERT_AFTER_FAILS = 3;

// Ek import link sync — sirf jo badla wahi likho (har ghante chalta hai), jo hat gaye unhe hatao
export async function syncImport(importId: string) {
  const imp = await db.roomCalendarImport.findUnique({ where: { id: importId } });
  if (!imp) return { ok: false, error: "Not found" };
  try {
    const res = await fetchCalendar(imp.url);
    if (!res.ok) throw new Error(`The link answered ${res.status}`);
    const text = (await res.text()).slice(0, 2_000_000);
    if (!text.includes("BEGIN:VCALENDAR")) throw new Error("This is not a calendar (.ics) link");
    const from = addDays(today(), -1);
    const events = parseIcs(text).filter((e) => e.end > from);

    const existing = await db.externalBlock.findMany({ where: { importId: imp.id }, select: { id: true, uid: true, start: true, end: true, summary: true, roomId: true } });
    const byUid = new Map(existing.map((b) => [b.uid, b]));
    const keep = new Set(events.map((e) => e.uid));
    const gone = existing.filter((b) => !keep.has(b.uid)).map((b) => b.id);
    const changed = events.filter((e) => {
      const b = byUid.get(e.uid);
      return !b || b.start.getTime() !== e.start.getTime() || b.end.getTime() !== e.end.getTime() || b.summary !== e.summary || b.roomId !== imp.roomId;
    });

    await db.$transaction(async (tx) => {
      if (gone.length) await tx.externalBlock.deleteMany({ where: { id: { in: gone } } });
      for (const e of changed) {
        await tx.externalBlock.upsert({
          where: { importId_uid: { importId: imp.id, uid: e.uid } },
          create: { roomId: imp.roomId, importId: imp.id, uid: e.uid, start: e.start, end: e.end, summary: e.summary },
          update: { start: e.start, end: e.end, summary: e.summary, roomId: imp.roomId },
        });
      }
      await tx.roomCalendarImport.update({ where: { id: imp.id }, data: { lastSyncAt: new Date(), lastError: null, failCount: 0 } });
    }, { timeout: 30000 });
    return { ok: true, count: events.length, changed: changed.length + gone.length };
  } catch (error) {
    const msg = error instanceof Error ? error.message.slice(0, 200) : "Sync failed";
    const upd = await db.roomCalendarImport.update({ where: { id: imp.id }, data: { lastSyncAt: new Date(), lastError: msg, failCount: { increment: 1 } } });
    // Theek hone tak ek hi alert — teesri baar fail hone pe
    if (upd.failCount === ALERT_AFTER_FAILS) {
      const room = await db.room.findUnique({ where: { id: imp.roomId }, select: { number: true } });
      await notifyHotel(
        imp.restaurantId,
        { title: `${imp.name} calendar not syncing`, body: `Room ${room?.number ?? ""}: ${msg}. Bookings from ${imp.name} may not block this room. Check the link in OTA calendar sync.`, url: "/hotel/dashboard/channels", tag: `ical-${imp.id}` },
        "rooms",
        imp.outletId
      ).catch(() => {});
    }
    return { ok: false, error: msg };
  }
}
