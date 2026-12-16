"use client";

import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { X } from "lucide-react";
import { ID_TYPES, PAY_METHODS, api, btnPrimary, btnSoft, inr, input } from "@/lib/hotel/ui";
import { HOURLY_SLABS, dayName, hoursLabel, istAt, istDayKey, istTime, slabFor } from "@/lib/hotel/hourly-calc";
import { roomTax } from "@/lib/hotel/tax";
import type { HourlyData } from "./types";

interface FreeRoom {
  id: string;
  number: string;
  floor: string | null;
  status: string;
  roomTypeId: string;
  free: boolean;
  why: string | null;
}

const STATUS_WHY: Record<string, string> = { CLEANING: "Cleaning", OCCUPIED: "Occupied", MAINTENANCE: "Maintenance" };

// Agla aadha ghanta — "19:30"
function nextHalfHour(nowMs: number) {
  const t = new Date(Math.ceil(nowMs / 1_800_000) * 1_800_000 + 5.5 * 3600_000);
  return t.toISOString().slice(11, 16);
}

// Naya ghante wala stay — walk-in (guest saamne, abhi check-in) ya reservation (aage ka din / samay)
export function HourlyForm({ data, onClose, onSaved }: { data: HourlyData; onClose: () => void; onSaved: (msg: string) => void }) {
  const [walkIn, setWalkIn] = useState(true);
  const [date, setDate] = useState(data.date >= data.today ? data.date : data.today);
  const [time, setTime] = useState(() => nextHalfHour(Date.now()));
  const firstSlab = HOURLY_SLABS.find((h) => data.roomTypes.some((t) => data.rates[t.id]?.[String(h)] != null)) ?? 3;
  const [hours, setHours] = useState<number>(firstSlab);
  const [other, setOther] = useState("");
  const [rooms, setRooms] = useState<FreeRoom[] | null>(null);
  const [roomId, setRoomId] = useState("");
  const [rate, setRate] = useState("");
  const [adults, setAdults] = useState("2");
  const [children, setChildren] = useState("0");
  const [source, setSource] = useState("PHONE");
  const [guest, setGuest] = useState({ phone: "", name: "", address: "", idType: "AADHAAR", idNumber: "" });
  const [returning, setReturning] = useState<number | null>(null);
  const [advance, setAdvance] = useState({ amount: "", method: "CASH" });
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const t = setInterval(() => setNowMs(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);

  const otherH = parseInt(other, 10);
  const h = other !== "" && otherH > 0 ? Math.min(24, otherH) : hours;
  const startMs = walkIn ? nowMs : istAt(date, time).getTime();
  const endMs = startMs + h * 3600_000;
  const startDay = istDayKey(startMs);
  const endDay = istDayKey(endMs);
  const inText = `${dayName(startDay, data.today)}, ${istTime(startMs)}`;
  const outText = `${dayName(endDay, data.today)}, ${istTime(endMs)}`;

  // Samay / ghante badle → kaunse rooms khaali
  const minuteKey = walkIn ? Math.floor(nowMs / 60_000) : 0;
  useEffect(() => {
    if (!walkIn && (!date || !/^\d{2}:\d{2}$/.test(time))) return;
    let stale = false;
    const q = walkIn ? `walkIn=1&hours=${h}` : `date=${date}&time=${time}&hours=${h}`;
    const t = setTimeout(() => {
      api<FreeRoom[]>(`/hotel/api/hourly/rooms?${q}`).then((r) => {
        if (stale) return;
        if (r.ok) setRooms(r.data);
        else toast.error(r.error);
      });
    }, 250);
    return () => {
      stale = true;
      clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [walkIn, date, time, h, minuteKey]);

  const why = (r: FreeRoom) => r.why ?? (walkIn && r.status !== "AVAILABLE" ? STATUS_WHY[r.status] ?? r.status : null);
  const usable = (r: FreeRoom) => !why(r);
  const room = rooms?.find((r) => r.id === roomId);
  const type = data.roomTypes.find((t) => t.id === room?.roomTypeId);

  // Chuna hua room ab khaali nahi (samay badla) — hata do
  useEffect(() => {
    if (rooms && roomId && !rooms.some((r) => r.id === roomId && usable(r))) setRoomId("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rooms, walkIn]);

  // Room type / ghante badle → apna likha rate hatao (slab lagega)
  useEffect(() => {
    setRate("");
  }, [type?.id, h]);

  // 10 digit phone → purana guest dhoondo
  useEffect(() => {
    const digits = guest.phone.replace(/\D/g, "").slice(-10);
    if (digits.length !== 10) {
      setReturning(null);
      return;
    }
    let stale = false;
    api<{ name: string; address: string | null; idType: string | null; idNumber: string | null; stays: number } | null>(`/hotel/api/guests?phone=${digits}`).then((r) => {
      if (stale || !r.ok || !r.data) return;
      const g = r.data;
      setReturning(g.stays);
      setGuest((cur) => ({ ...cur, name: cur.name || g.name, address: cur.address || g.address || "", idType: g.idType || cur.idType, idNumber: cur.idNumber || g.idNumber || "" }));
    });
    return () => {
      stale = true;
    };
  }, [guest.phone]);

  const slab = type ? slabFor(data.rates, type.id, type.baseRate, h) : null;
  const price = rate !== "" ? Number(rate) || 0 : slab?.rate ?? 0;
  const lower = !!slab && rate !== "" && price < slab.rate;
  const tax = roomTax(price, 1, data.tax);

  const grouped = useMemo(
    () =>
      data.roomTypes
        .map((t) => ({
          type: t,
          rooms: (rooms ?? []).filter((r) => r.roomTypeId === t.id),
          slabs: HOURLY_SLABS.filter((x) => data.rates[t.id]?.[String(x)] != null).map((x) => `${x} hrs ${inr(data.rates[t.id][String(x)])}`),
        }))
        .filter((g) => g.rooms.length > 0),
    [rooms, data.roomTypes, data.rates]
  );
  const freeCount = (rooms ?? []).filter(usable).length;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roomId) return toast.error("Please choose a free room");
    if (lower && !data.canDiscount) return toast.error(`Only the owner, or staff allowed to give discounts, can set a rate below the ${slab!.label}.`);
    setSaving(true);
    const r = await api<{ id: string; stayNumber: string; roomNumber: string; end: string }>("/hotel/api/hourly", "POST", {
      roomId,
      walkIn,
      date: walkIn ? undefined : date,
      time: walkIn ? undefined : time,
      hours: h,
      adults,
      children,
      rate: rate === "" ? undefined : rate,
      source: walkIn ? "WALK_IN" : source,
      notes,
      guest: { ...guest, idType: guest.idNumber ? guest.idType : "" },
      advance: !walkIn && Number(advance.amount) > 0 ? advance : undefined,
    });
    setSaving(false);
    if (!r.ok) return toast.error(r.error);
    onSaved(walkIn ? `Room ${r.data.roomNumber} checked in · ${r.data.stayNumber} · out by ${istTime(r.data.end)}` : `Booked room ${r.data.roomNumber} · ${r.data.stayNumber} · ${inText}`);
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-end sm:items-center justify-center z-50 sm:p-4">
      <form onSubmit={submit} className="bg-white rounded-t-2xl sm:rounded-2xl w-full max-w-2xl max-h-[92vh] overflow-y-auto">
        <div className="sticky top-0 bg-white border-b px-5 py-4 flex items-center justify-between z-10">
          <div>
            <h3 className="text-lg font-bold text-gray-900">Hourly booking</h3>
            <p className="text-xs text-gray-500">Room by the hour · check-out the same day</p>
          </div>
          <button type="button" onClick={onClose} className="w-9 h-9 -mr-2 flex items-center justify-center text-gray-500" aria-label="Close">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          <div role="radiogroup" aria-label="Booking type" className="grid grid-cols-2 gap-2">
            {[
              { v: true, label: "Walk-in", sub: "Guest is here now" },
              { v: false, label: "Reservation", sub: "Book a time for later" },
            ].map((o) => (
              <button
                type="button"
                role="radio"
                aria-checked={walkIn === o.v}
                key={o.label}
                onClick={() => setWalkIn(o.v)}
                className={`rounded-xl border-2 p-3 text-left ${walkIn === o.v ? "border-[#1E6FD9] bg-[#E8F3FE]" : "border-gray-200 hover:bg-gray-50"}`}
              >
                <span className="block font-semibold text-sm">{o.label}</span>
                <span className="block text-xs text-gray-500">{o.sub}</span>
              </button>
            ))}
          </div>

          {!walkIn && (
            <div className="grid grid-cols-2 gap-3">
              <label className="text-sm font-medium text-gray-700">
                Date
                <input type="date" className={`${input} mt-1`} value={date} min={data.today} onChange={(e) => setDate(e.target.value)} required />
              </label>
              <label className="text-sm font-medium text-gray-700">
                Arrival time
                <input type="time" className={`${input} mt-1`} value={time} onChange={(e) => setTime(e.target.value)} required />
              </label>
            </div>
          )}

          <div>
            <p className="text-sm font-medium text-gray-700 mb-1.5">How many hours</p>
            <div className="flex flex-wrap items-center gap-2">
              {HOURLY_SLABS.map((x) => (
                <button
                  type="button"
                  key={x}
                  onClick={() => {
                    setHours(x);
                    setOther("");
                  }}
                  aria-pressed={other === "" && hours === x}
                  className={`h-10 px-3 rounded-lg border text-sm font-medium ${other === "" && hours === x ? "bg-[#1E6FD9] border-[#1E6FD9] text-white" : "bg-white hover:bg-gray-50"}`}
                >
                  {hoursLabel(x)}
                </button>
              ))}
              <label className="flex items-center gap-2 text-sm text-gray-700">
                Other
                <input type="number" min={1} max={24} className={input.replace("w-full", "w-24")} value={other} onChange={(e) => setOther(e.target.value)} placeholder="hours" aria-label="Other number of hours" />
              </label>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-xl bg-[#E8F3FE] border border-blue-200 px-4 py-3 text-[#0B2545]">
            <div>
              <p className="text-[11px] font-bold tracking-wide text-[#1558B0]">CHECK-IN</p>
              <p className="font-bold">{inText}</p>
            </div>
            <span aria-hidden="true" className="text-[#1558B0]">→</span>
            <div>
              <p className="text-[11px] font-bold tracking-wide text-[#1558B0]">CHECK-OUT</p>
              <p className="font-bold">{outText}</p>
            </div>
            <p className="ml-auto text-sm font-semibold">{hoursLabel(h)}</p>
          </div>

          <div>
            <p className="text-sm font-medium text-gray-700 mb-1.5">
              Room {rooms && <span className="font-normal text-gray-500">· {freeCount} free for this time</span>}
            </p>
            {!rooms ? (
              <p className="text-sm text-gray-400">Checking free rooms…</p>
            ) : grouped.length === 0 ? (
              <p className="text-sm text-gray-500">No rooms set up yet. Add rooms in Rooms & rates.</p>
            ) : (
              <div className="space-y-3">
                {grouped.map((g) => (
                  <div key={g.type.id}>
                    <p className="text-xs font-semibold text-gray-500 mb-1">
                      {g.type.name} · {g.slabs.length ? g.slabs.join(" · ") : `no hourly rate, full day ${inr(g.type.baseRate)}`}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {g.rooms.map((r) => {
                        const reason = why(r);
                        return (
                          <button
                            type="button"
                            key={r.id}
                            disabled={!!reason}
                            onClick={() => setRoomId(r.id)}
                            aria-pressed={roomId === r.id}
                            title={reason ?? undefined}
                            className={`min-w-24 px-3 py-1.5 rounded-lg border text-sm font-semibold flex flex-col items-center ${
                              roomId === r.id ? "bg-[#1E6FD9] border-[#1E6FD9] text-white" : reason ? "bg-gray-100 text-gray-600 cursor-not-allowed" : "bg-white hover:bg-gray-50"
                            }`}
                          >
                            <span>{r.number}</span>
                            <span className="text-[11px] font-medium leading-tight">{reason ?? "Free"}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <label className="text-sm font-medium text-gray-700">
              Adults
              <input type="number" min={1} max={20} className={`${input} mt-1`} value={adults} onChange={(e) => setAdults(e.target.value)} required />
            </label>
            <label className="text-sm font-medium text-gray-700">
              Children
              <input type="number" min={0} max={20} className={`${input} mt-1`} value={children} onChange={(e) => setChildren(e.target.value)} />
            </label>
            <label className="col-span-2 text-sm font-medium text-gray-700">
              Rate for this stay (₹, without GST)
              <input
                type="number"
                min={0}
                className={`${input} mt-1`}
                value={rate}
                onChange={(e) => setRate(e.target.value)}
                placeholder={slab ? `${slab.rate} (${slab.label})` : "Choose a room first"}
              />
            </label>
          </div>
          {lower && (
            <p className={`text-xs rounded-lg border p-2 ${data.canDiscount ? "text-amber-800 bg-amber-50 border-amber-200" : "text-red-700 bg-red-50 border-red-200"}`}>
              Lower than the {slab!.label} ({inr(slab!.rate)}).{" "}
              {data.canDiscount ? "You are allowed to give this discount." : "Only the owner, or staff allowed to give discounts, can set a lower rate."}
            </p>
          )}

          <div className="border-t pt-4">
            <p className="font-semibold text-gray-900 mb-3">Guest</p>
            <div className="grid sm:grid-cols-2 gap-3">
              <label className="text-sm font-medium text-gray-700">
                Mobile *
                <input className={`${input} mt-1`} inputMode="numeric" autoComplete="off" value={guest.phone} onChange={(e) => setGuest({ ...guest, phone: e.target.value })} placeholder="10-digit number" required />
                {returning !== null && <span className="block text-xs text-green-700 mt-1">Returning guest · {returning} past stay{returning === 1 ? "" : "s"}</span>}
              </label>
              <label className="text-sm font-medium text-gray-700">
                Name *
                <input className={`${input} mt-1`} value={guest.name} onChange={(e) => setGuest({ ...guest, name: e.target.value })} required maxLength={80} />
              </label>
              <label className="text-sm font-medium text-gray-700">
                ID proof {walkIn && "*"}
                <select className={`${input} mt-1`} value={guest.idType} onChange={(e) => setGuest({ ...guest, idType: e.target.value })}>
                  {ID_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                </select>
              </label>
              <label className="text-sm font-medium text-gray-700">
                ID number {walkIn && "*"}
                <input className={`${input} mt-1`} value={guest.idNumber} onChange={(e) => setGuest({ ...guest, idNumber: e.target.value })} required={walkIn} maxLength={40} />
              </label>
              <label className="sm:col-span-2 text-sm font-medium text-gray-700">
                Address / city
                <input className={`${input} mt-1`} value={guest.address} onChange={(e) => setGuest({ ...guest, address: e.target.value })} maxLength={300} />
              </label>
            </div>
          </div>

          <div className="border-t pt-4 grid sm:grid-cols-3 gap-3">
            {!walkIn && (
              <label className="text-sm font-medium text-gray-700">
                Booked via
                <select className={`${input} mt-1`} value={source} onChange={(e) => setSource(e.target.value)}>
                  <option value="PHONE">Phone</option>
                  <option value="OTHER">Other</option>
                </select>
              </label>
            )}
            {!walkIn && (
              <label className="text-sm font-medium text-gray-700">
                Advance (₹)
                <div className="flex gap-2 mt-1">
                  <input type="number" min={0} className={input} value={advance.amount} onChange={(e) => setAdvance({ ...advance, amount: e.target.value })} placeholder="0" />
                  <select className={input.replace("w-full", "w-24")} value={advance.method} onChange={(e) => setAdvance({ ...advance, method: e.target.value })} aria-label="Advance paid by">
                    {PAY_METHODS.map((m) => <option key={m} value={m}>{m}</option>)}
                  </select>
                </div>
              </label>
            )}
            <label className={`text-sm font-medium text-gray-700 ${walkIn ? "sm:col-span-3" : ""}`}>
              Notes
              <input className={`${input} mt-1`} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} />
            </label>
          </div>
        </div>

        <div className="sticky bottom-0 bg-white border-t px-5 py-3 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-gray-700">
            {room ? (
              <>
                {inr(price)}
                {tax.roomService > 0 && ` + service ${inr(tax.roomService)}`}
                {tax.taxAmount > 0 && ` + GST ${tax.taxPercent}% ${inr(tax.taxAmount)}`} = <b>{inr(tax.roomTotal)}</b>
              </>
            ) : (
              "Choose a room to see the price"
            )}
          </p>
          <div className="flex gap-2">
            <button type="button" onClick={onClose} className={btnSoft}>Cancel</button>
            <button disabled={saving || !roomId} className={btnPrimary}>{saving ? "Saving..." : walkIn ? "Check in" : "Save booking"}</button>
          </div>
        </div>
      </form>
    </div>
  );
}
