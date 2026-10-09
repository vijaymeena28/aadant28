import { parseDateKey } from "@/lib/hotel";

// List ke date filter — ?from=2026-10-01&to=2026-10-09 (IST din). Server side.

// IST din ki shuruaat / aakhri pal (createdAt jaise timestamps ke liye)
export function istDayStart(key: string) {
  return new Date(`${key}T00:00:00+05:30`);
}
export function istDayEnd(key: string) {
  return new Date(`${key}T23:59:59.999+05:30`);
}

export function readRange(url: URL) {
  const from = parseDateKey(url.searchParams.get("from"));
  const to = parseDateKey(url.searchParams.get("to"));
  if (!from && !to) return null;
  const f = from ? from.toISOString().slice(0, 10) : null;
  const t = to ? to.toISOString().slice(0, 10) : null;
  return {
    // @db.Date wale (checkIn / checkOut) ke liye
    fromDate: from,
    toDate: to,
    // createdAt jaise timestamps ke liye
    fromTime: f ? istDayStart(f) : null,
    toTime: t ? istDayEnd(t) : null,
  };
}

// createdAt filter
export function createdIn(range: ReturnType<typeof readRange>) {
  if (!range) return {};
  return { createdAt: { ...(range.fromTime ? { gte: range.fromTime } : {}), ...(range.toTime ? { lte: range.toTime } : {}) } };
}
