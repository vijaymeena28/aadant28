"use client";

import { istAt, istTime } from "@/lib/hotel/hourly-calc";
import type { HourlyData } from "./types";

// Din ki time-line — har room ki ek line. Ek room din mein kai baar diya gaya ho toh sab patti ek hi line pe.
// Grey = purani (raat wali) ya OTA booking, laal = booked samay se zyada ruka, laal line = abhi.
const TONE = {
  RESERVED: "bg-indigo-100 text-indigo-800 border-indigo-300",
  CHECKED_IN: "bg-blue-100 text-blue-900 border-blue-300",
  CHECKED_OUT: "bg-green-100 text-green-900 border-green-300",
  over: "bg-red-100 text-red-800 border-red-300",
  night: "bg-gray-100 text-gray-700 border-gray-300",
} as const;

const shortTime = (v: string | number) => istTime(v).replace(":00 ", " ");

export function Timeline({ data, nowMs }: { data: HourlyData; nowMs: number }) {
  const dayStart = istAt(data.date, "00:00").getTime();
  // 6 AM se raat 12 tak; koi stay 6 se pehle ho toh raat 12 se
  const early = [...data.stays.map((s) => Date.parse(s.start)), ...data.blocks.map((b) => Date.parse(b.start))].some((t) => t < dayStart + 6 * 3600_000 && t >= dayStart);
  const fromH = early ? 0 : 6;
  const from = dayStart + fromH * 3600_000;
  const to = dayStart + 24 * 3600_000;
  const span = to - from;
  const pos = (t: number) => `${((Math.min(to, Math.max(from, t)) - from) / span) * 100}%`;
  const width = (a: number, b: number) => `${(Math.max(0, Math.min(to, b) - Math.max(from, a)) / span) * 100}%`;
  const ticks: number[] = [];
  for (let h = fromH; h <= 24; h += 2) ticks.push(dayStart + h * 3600_000);
  const showNow = data.date === data.today && nowMs > from && nowMs < to;

  type Bar = { key: string; left: string; width: string; text: string; title: string; tone: string };
  const rows = data.rooms.map((room) => {
    const bars: Bar[] = [];
    for (const b of data.blocks.filter((x) => x.roomId === room.id)) {
      const a = Date.parse(b.start);
      const e = Date.parse(b.end);
      bars.push({ key: `n${a}`, left: pos(a), width: width(a, e), text: b.label, title: `${b.label} · ${istTime(a)} – ${istTime(e)}`, tone: TONE.night });
    }
    const mine = data.stays.filter((s) => s.roomId === room.id && s.status !== "CANCELLED" && s.status !== "NO_SHOW");
    for (const s of mine) {
      const a = Date.parse(s.checkedInAt ?? s.start);
      const plannedEnd = Date.parse(s.end);
      const e = s.status === "CHECKED_OUT" && s.checkedOutAt ? Date.parse(s.checkedOutAt) : plannedEnd;
      const first = s.guestName.split(" ")[0];
      bars.push({ key: s.id, left: pos(a), width: width(a, e), text: `${first} · ${shortTime(a)}–${shortTime(e)}`, title: `${s.guestName} (${s.stayNumber}) · ${istTime(a)} – ${istTime(e)}`, tone: TONE[s.status as keyof typeof TONE] ?? TONE.RESERVED });
      if (s.status === "CHECKED_IN" && nowMs > plannedEnd) {
        bars.push({ key: `${s.id}-over`, left: pos(plannedEnd), width: width(plannedEnd, nowMs), text: "Over", title: `${s.guestName} is still in, past the booked time`, tone: TONE.over });
      }
    }
    const count = mine.length;
    return { room, bars, count };
  });

  return (
    <div className="overflow-x-auto">
      <div className="min-w-[760px] pr-6">
        <div className="flex mb-1.5">
          <div className="w-28 shrink-0" />
          <div className="relative flex-1 h-4">
            {ticks.map((t) => (
              <span key={t} className="absolute top-0 -translate-x-1/2 text-[11px] text-gray-500 whitespace-nowrap" style={{ left: pos(t) }}>
                {shortTime(t === to ? to - 1 : t).replace("11:59 PM", "12 AM")}
              </span>
            ))}
          </div>
        </div>
        {rows.map(({ room, bars, count }) => (
          <div key={room.id} className="flex items-center mb-1.5">
            <div className="w-28 shrink-0 pr-2">
              <p className="text-sm font-semibold text-gray-900 leading-tight">Room {room.number}</p>
              <p className="text-[11px] text-gray-500 leading-tight truncate">{data.roomTypes.find((t) => t.id === room.roomTypeId)?.name}</p>
              {count > 0 && <p className="text-[11px] font-semibold text-[#1558B0] leading-tight">{count} hourly stay{count === 1 ? "" : "s"}</p>}
            </div>
            <div
              className="relative flex-1 h-11 rounded-lg bg-gray-50"
              style={{ backgroundImage: `repeating-linear-gradient(to right, #E5E7EB 0 1px, transparent 1px ${100 / (ticks.length - 1)}%)` }}
            >
              {bars.map((b) => (
                <div
                  key={b.key}
                  title={b.title}
                  className={`absolute top-1.5 bottom-1.5 rounded-md border px-2 flex items-center text-xs font-semibold overflow-hidden whitespace-nowrap text-ellipsis ${b.tone}`}
                  style={{ left: b.left, width: b.width }}
                >
                  <span className="truncate">{b.text}</span>
                </div>
              ))}
              {showNow && <div className="absolute top-0 bottom-0 w-0.5 bg-red-600" style={{ left: pos(nowMs) }} aria-hidden="true" />}
            </div>
          </div>
        ))}
        <div className="flex flex-wrap gap-x-4 gap-y-1 mt-3 text-xs text-gray-600">
          {[
            ["In house", TONE.CHECKED_IN],
            ["Upcoming", TONE.RESERVED],
            ["Checked out", TONE.CHECKED_OUT],
            ["Time over", TONE.over],
            ["Room booking (night)", TONE.night],
          ].map(([label, tone]) => (
            <span key={label} className="inline-flex items-center gap-1.5">
              <span className={`w-3 h-3 rounded-sm border ${tone}`} aria-hidden="true" />
              {label}
            </span>
          ))}
          {showNow && (
            <span className="inline-flex items-center gap-1.5">
              <span className="w-0.5 h-3.5 bg-red-600" aria-hidden="true" />
              Now {istTime(nowMs)}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
