"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { X } from "lucide-react";
import { ForeignFields, type ForeignInfo } from "./foreign-fields";
import { IdPhotoPicker } from "./id-photo-picker";
import { sendWhatsApp } from "@/lib/hotel/wa-share";
import { ID_TYPES, PAY_METHODS, SOURCES, addDaysKey, api, btnPrimary, btnSoft, inr, input, nightsKey } from "@/lib/hotel/ui";
import { MEAL_LABEL, planRate, plansOf, type MealPlan } from "@/lib/hotel/meal-plans";
import { splitTariff, type TaxSettings } from "@/lib/hotel/tax";

interface RoomType {
  id: string;
  name: string;
  baseRate: number;
  maxAdults: number;
  maxChildren: number;
  extraBedRate: number;
  cpRate: number | null;
  mapRate: number | null;
  apRate: number | null;
}
interface AvailRoom {
  id: string;
  number: string;
  floor: string | null;
  status: string;
  roomTypeId: string;
  free: boolean;
}

// Nayi booking — walk-in (guest saamne, abhi check-in) ya aage ki reservation
export function BookingForm({
  today,
  initialRoomId,
  initialWalkIn,
  initialBlock,
  initialSource,
  onClose,
}: {
  today: string;
  initialRoomId?: string | null;
  initialWalkIn?: boolean;
  // Airbnb / Booking.com ki booking ka guest — wahi room, check-out tak
  initialBlock?: { id: string; site: string; checkOut: string } | null;
  // OTA ke booking email se — us site ka source (Booking.com / MakeMyTrip …)
  initialSource?: string | null;
  onClose: () => void;
}) {
  const router = useRouter();
  const [walkIn, setWalkIn] = useState(!!initialWalkIn);
  const [checkIn, setCheckIn] = useState(today);
  const [checkOut, setCheckOut] = useState(initialBlock && initialBlock.checkOut > today ? initialBlock.checkOut : addDaysKey(today, 1));
  const [roomTypes, setRoomTypes] = useState<RoomType[]>([]);
  const [rooms, setRooms] = useState<AvailRoom[] | null>(null);
  const [roomId, setRoomId] = useState(initialRoomId ?? "");
  // Khaali = rate calendar (har raat ka apna rate). Staff likhe toh har raat wahi
  const [rate, setRate] = useState("");
  const [quotes, setQuotes] = useState<Record<string, { total: number; avg: number; nights: { date: string; rate: number; kind: string; label?: string | null }[] }>>({});
  const [adults, setAdults] = useState("2");
  const [children, setChildren] = useState("0");
  const [extraBeds, setExtraBeds] = useState("0");
  // Meal plan — EP / CP / MAP / AP (room type pe jo milte hain)
  const [mealPlan, setMealPlan] = useState<MealPlan>("EP");
  const [source, setSource] = useState(initialBlock ? "ONLINE" : initialSource && SOURCES.some((s) => s.value === initialSource) ? initialSource : "PHONE");
  const [notes, setNotes] = useState("");
  const [guest, setGuest] = useState({ phone: "", name: "", email: "", address: "", idType: "AADHAAR", idNumber: "" });
  // Guest ki ID ki photo (aage + peeche) — optional
  const [idPhotos, setIdPhotos] = useState<string[]>([]);
  const [returning, setReturning] = useState<number | null>(null);
  // Videshi guest (Form C)
  const [foreign, setForeign] = useState<ForeignInfo | null>(null);
  const [advance, setAdvance] = useState({ amount: "", method: "CASH" });
  const [saving, setSaving] = useState(false);
  // Advanced billing — gross tariff (GST ke saath) room + meal plan mein bante; B2B bill ke liye company
  const [tax, setTax] = useState<TaxSettings | null>(null);
  const [gross, setGross] = useState("");
  const [roomPart, setRoomPart] = useState("");
  const [billTo, setBillTo] = useState({ name: "", gstin: "", address: "" });

  useEffect(() => {
    api<{ roomTypes: RoomType[]; tax?: TaxSettings }>("/hotel/api/rooms").then((r) => {
      if (!r.ok) return;
      setRoomTypes(r.data.roomTypes);
      setTax(r.data.tax ?? null);
    });
  }, []);

  // Walk-in = aaj se
  useEffect(() => {
    if (walkIn) {
      setCheckIn(today);
      setCheckOut((co) => (co <= today ? addDaysKey(today, 1) : co));
    }
  }, [walkIn, today]);

  // Dates badle → kaunse rooms khaali
  useEffect(() => {
    if (checkOut <= checkIn) return;
    let stale = false;
    setRooms(null);
    api<AvailRoom[]>(`/hotel/api/availability?checkIn=${checkIn}&checkOut=${checkOut}${initialBlock ? `&block=${initialBlock.id}` : ""}`).then((r) => {
      if (stale) return;
      if (r.ok) setRooms(r.data);
      else toast.error(r.error);
    });
    api<typeof quotes>(`/hotel/api/rate-quote?checkIn=${checkIn}&checkOut=${checkOut}`).then((r) => {
      if (!stale && r.ok) setQuotes(r.data);
    });
    return () => {
      stale = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [checkIn, checkOut]);

  const usable = (r: AvailRoom) => r.free && (!walkIn || r.status === "AVAILABLE");
  const room = rooms?.find((r) => r.id === roomId);
  const type = roomTypes.find((t) => t.id === room?.roomTypeId);

  // Chuna hua room ab nahi milta (dates badli) — hata do
  useEffect(() => {
    if (rooms && roomId && !rooms.some((r) => r.id === roomId && usable(r))) setRoomId("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rooms, walkIn]);

  // Room type badla → apna likha rate hatao (calendar ka rate lagega)
  useEffect(() => {
    setRate("");
  }, [type?.id]);

  // 10 digit phone → purana guest dhoondo
  useEffect(() => {
    const digits = guest.phone.replace(/\D/g, "").slice(-10);
    if (digits.length !== 10) {
      setReturning(null);
      return;
    }
    let stale = false;
    api<{ name: string; email: string | null; address: string | null; idType: string | null; idNumber: string | null; stays: number } | null>(
      `/hotel/api/guests?phone=${digits}`
    ).then((r) => {
      if (stale || !r.ok || !r.data) return;
      const g = r.data;
      setReturning(g.stays);
      setGuest((cur) => ({
        ...cur,
        name: cur.name || g.name,
        email: cur.email || g.email || "",
        address: cur.address || g.address || "",
        idType: g.idType || cur.idType,
        idNumber: cur.idNumber || g.idNumber || "",
      }));
    });
    return () => {
      stale = true;
    };
  }, [guest.phone]);

  const nights = checkOut > checkIn ? nightsKey(checkIn, checkOut) : 0;
  const q = type ? quotes[type.id] : undefined;
  const bedsPerNight = (Number(extraBeds) || 0) * (type?.extraBedRate ?? 0);
  const roomTotal = rate !== "" ? (Number(rate) || 0) * nights : q?.total ?? (type?.baseRate ?? 0) * nights;
  // Room type badla aur woh plan wahan nahi — EP
  const plans = type ? plansOf(type) : (["EP"] as MealPlan[]);
  const plan: MealPlan = plans.includes(mealPlan) ? mealPlan : "EP";
  const advanced = !!tax?.advanced;
  const grossNum = advanced ? Number(gross) || 0 : 0;
  const cap = tax?.roomTariffCap ?? null;
  // Room wala hissa — khaali ho toh limit tak (limit na ho toh poora)
  const roomPartNum = grossNum ? Math.min(roomPart === "" ? grossNum : Number(roomPart) || 0, cap ?? grossNum, grossNum) : 0;
  const split = tax && grossNum ? splitTariff(grossNum, roomPartNum, tax) : null;
  // Gross tariff diya ho toh meal plan ka paisa usi mein hai
  const mealTotal = split ? 0 : (type ? planRate(type, plan) ?? 0 : 0) * ((Number(adults) || 0) + (Number(children) || 0)) * nights;
  const estimate = split ? (split.ratePerNight + split.planPerNight + bedsPerNight) * nights : roomTotal + bedsPerNight * nights + mealTotal;
  const perNight = nights ? estimate / nights : 0;
  const special = q?.nights.filter((x) => x.kind !== "base") ?? [];

  const grouped = useMemo(() => {
    const list = rooms ?? [];
    return roomTypes
      .map((t) => ({ type: t, rooms: list.filter((r) => r.roomTypeId === t.id) }))
      .filter((g) => g.rooms.length > 0);
  }, [rooms, roomTypes]);
  const freeCount = (rooms ?? []).filter(usable).length;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roomId) return toast.error("Please choose a room");
    setSaving(true);
    const r = await api<{ id: string; bookingNumber: string; discountPending?: boolean }>("/hotel/api/bookings", "POST", {
      roomId,
      checkIn,
      checkOut,
      adults,
      children,
      extraBeds,
      mealPlan: plan,
      ratePerNight: split || rate === "" ? undefined : rate,
      ...(split ? { grossTariff: grossNum, roomPart: roomPartNum } : {}),
      ...(advanced ? { billToName: billTo.name, billToGstin: billTo.gstin, billToAddress: billTo.address } : {}),
      source: walkIn ? "WALK_IN" : source,
      notes,
      walkIn,
      guest: { ...guest, idType: guest.idNumber ? guest.idType : "", foreignInfo: foreign },
      idPhotos: idPhotos.map((data) => ({ data, guest: 0 })),
      advance: Number(advance.amount) > 0 ? advance : undefined,
      fromBlockId: initialBlock?.id,
    });
    setSaving(false);
    if (!r.ok) return toast.error(r.error);
    toast.success(walkIn ? `Checked in · ${r.data.bookingNumber}` : `Booked · ${r.data.bookingNumber}`);
    // Aage ki booking — guest ko confirmation (walk-in saamne hai)
    if (!walkIn) {
      const id = r.data.id;
      toast("Send the confirmation to the guest?", { action: { label: "WhatsApp", onClick: () => sendWhatsApp(id, "confirm") }, duration: 15000 });
    }
    if (r.data.discountPending) toast.info("The lower rate is sent to the owner for approval. Until then the room type rate is on the bill.", { duration: 8000 });
    router.push(`/dashboard/bookings/${r.data.id}`);
  };

  const overCapacity = type && (Number(adults) > type.maxAdults + (Number(extraBeds) || 0) || Number(children) > type.maxChildren);

  return (
    <div className="fixed inset-0 bg-black/50 flex items-end sm:items-center justify-center z-50 sm:p-4">
      <form onSubmit={submit} className="bg-white rounded-t-2xl sm:rounded-2xl w-full max-w-2xl max-h-[92vh] overflow-y-auto">
        <div className="sticky top-0 bg-white border-b px-5 py-4 flex items-center justify-between z-10">
          <h3 className="text-lg font-bold text-gray-900">New booking</h3>
          <button type="button" onClick={onClose} className="w-9 h-9 -mr-2 flex items-center justify-center text-gray-500" aria-label="Close">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {/* OTA guest — naam / phone / ID yahan bharo; paisa site pe diya ho toh rate badlo */}
          {initialBlock && (
            <div className="rounded-xl bg-purple-50 border border-purple-200 p-3 text-sm text-purple-900">
              <p className="font-semibold">Guest who booked on {initialBlock.site}</p>
              <p className="mt-0.5">Fill in their name, phone and ID. If they already paid on {initialBlock.site}, set the room rate to what you receive (or 0) so the bill does not ask them again.</p>
            </div>
          )}
          {/* Walk-in / reservation */}
          <div role="radiogroup" aria-label="Booking type" className="grid grid-cols-2 gap-2">
            {[
              { v: true, label: "Walk-in", sub: "Guest is here, check in now" },
              { v: false, label: "Reservation", sub: "Book for a later date" },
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

          {/* Dates */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <label className="text-sm font-medium text-gray-700">
              Check-in
              <input type="date" className={`${input} mt-1`} value={checkIn} min={today} disabled={walkIn}
                onChange={(e) => {
                  setCheckIn(e.target.value);
                  if (checkOut <= e.target.value) setCheckOut(addDaysKey(e.target.value, 1));
                }} required />
            </label>
            <label className="text-sm font-medium text-gray-700">
              Check-out
              <input type="date" className={`${input} mt-1`} value={checkOut} min={addDaysKey(checkIn, 1)} onChange={(e) => setCheckOut(e.target.value)} required />
            </label>
            <div className="text-sm text-gray-600 self-end pb-2.5 col-span-2 sm:col-span-1">
              <b>{nights}</b> night{nights === 1 ? "" : "s"}
            </div>
          </div>

          {/* Room */}
          <div>
            <p className="text-sm font-medium text-gray-700 mb-1.5">
              Room {rooms && <span className="font-normal text-gray-500">· {freeCount} free for these dates</span>}
            </p>
            {!rooms ? (
              <p className="text-sm text-gray-400">Checking free rooms…</p>
            ) : grouped.length === 0 ? (
              <p className="text-sm text-gray-500">No rooms set up yet. Add rooms in Rooms & rates.</p>
            ) : (
              <div className="space-y-3">
                {grouped.map((g) => (
                  <div key={g.type.id}>
                    <p className="text-xs font-semibold text-gray-500 mb-1">{g.type.name} · {inr(g.type.baseRate)}</p>
                    <div className="flex flex-wrap gap-2">
                      {g.rooms.map((r) => {
                        const ok = usable(r);
                        return (
                          <button
                            type="button"
                            key={r.id}
                            disabled={!ok}
                            onClick={() => setRoomId(r.id)}
                            aria-pressed={roomId === r.id}
                            title={ok ? undefined : r.free ? `Room is ${r.status.toLowerCase()}` : "Booked for these dates"}
                            className={`min-w-14 h-11 px-3 rounded-lg border text-sm font-semibold ${
                              roomId === r.id
                                ? "bg-[#1E6FD9] border-[#1E6FD9] text-white"
                                : ok
                                  ? "bg-white hover:bg-gray-50"
                                  : "bg-gray-100 text-gray-400 line-through cursor-not-allowed"
                            }`}
                          >
                            {r.number}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Log + rate */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <label className="text-sm font-medium text-gray-700">
              Adults
              <input type="number" min={1} max={20} className={`${input} mt-1`} value={adults} onChange={(e) => setAdults(e.target.value)} required />
            </label>
            <label className="text-sm font-medium text-gray-700">
              Children
              <input type="number" min={0} max={20} className={`${input} mt-1`} value={children} onChange={(e) => setChildren(e.target.value)} />
            </label>
            <label className="text-sm font-medium text-gray-700">
              Extra beds
              <input type="number" min={0} max={5} className={`${input} mt-1`} value={extraBeds} onChange={(e) => setExtraBeds(e.target.value)} />
            </label>
            <label className="text-sm font-medium text-gray-700">
              Rate / night (₹)
              <input type="number" min={0} className={`${input} mt-1`} value={split ? String(split.ratePerNight) : rate} disabled={!!split} onChange={(e) => setRate(e.target.value)} placeholder={q ? `${Math.round(q.avg)} (calendar)` : type ? String(type.baseRate) : ""} />
            </label>
          </div>
          {/* Advanced billing — gross tariff (GST ke saath) ko room tariff + meal plan mein baanto */}
          {advanced && (
            <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-3 space-y-2">
              <div className="grid grid-cols-2 gap-3">
                <label className="text-sm font-medium text-gray-700">
                  Gross tariff / night (₹, with GST)
                  <input type="number" min={0} step="0.01" className={`${input} mt-1`} value={gross} onChange={(e) => setGross(e.target.value)} placeholder="e.g. 10500" />
                </label>
                <label className="text-sm font-medium text-gray-700">
                  Room part (₹, with GST)
                  <input type="number" min={0} step="0.01" max={cap ?? undefined} className={`${input} mt-1`} value={roomPart} onChange={(e) => setRoomPart(e.target.value)} disabled={!grossNum}
                    placeholder={grossNum ? String(Math.min(grossNum, cap ?? grossNum)) : cap ? `up to ${cap}` : ""} />
                </label>
              </div>
              {split ? (
                <p className="text-xs text-gray-700">
                  Room tariff {inr(split.ratePerNight)} + GST = <b>{inr(split.roomGross)}</b>
                  {split.planPerNight > 0 && <> · Meal plan {inr(split.planPerNight)} + GST {split.planTaxPercent}% = <b>{inr(split.planGross)}</b></>}
                  {" "}a night. Both show as separate lines on the bill.
                </p>
              ) : (
                <p className="text-xs text-gray-500">
                  Leave empty to use the normal rate. {cap ? `The room part stays within ${inr(cap)}; the rest goes to the meal plan.` : "Set the room tariff limit in Settings to split automatically."}
                </p>
              )}
              <div className="grid grid-cols-2 gap-3">
                <label className="text-sm font-medium text-gray-700">
                  Company / trade name (B2B bill)
                  <input className={`${input} mt-1`} value={billTo.name} onChange={(e) => setBillTo({ ...billTo, name: e.target.value })} maxLength={120} placeholder="Optional" />
                </label>
                <label className="text-sm font-medium text-gray-700">
                  Company GSTIN
                  <input className={`${input} mt-1 uppercase`} value={billTo.gstin} onChange={(e) => setBillTo({ ...billTo, gstin: e.target.value.toUpperCase() })} maxLength={15} placeholder="Optional" />
                </label>
              </div>
              {(billTo.name || billTo.gstin) && (
                <label className="block text-sm font-medium text-gray-700">
                  Company address
                  <input className={`${input} mt-1`} value={billTo.address} onChange={(e) => setBillTo({ ...billTo, address: e.target.value })} maxLength={300} placeholder="Optional" />
                </label>
              )}
            </div>
          )}
          {/* Meal plan — room type pe jo plan milte hain wahi */}
          {plans.length > 1 && (
            <div>
              <p className="text-sm font-medium text-gray-700 mb-1">Meal plan</p>
              <div className="flex flex-wrap gap-2">
                {plans.map((p) => (
                  <button type="button" key={p} onClick={() => setMealPlan(p)} aria-pressed={plan === p}
                    className={`h-10 px-3 rounded-lg border text-sm font-medium ${plan === p ? "bg-[#1E6FD9] border-[#1E6FD9] text-white" : "bg-white hover:bg-gray-50"}`}>
                    {MEAL_LABEL[p]}{p !== "EP" && type && !split ? ` +${inr(planRate(type, p) ?? 0)}` : ""}
                  </button>
                ))}
              </div>
              {plan !== "EP" && !split && <p className="text-xs text-gray-500 mt-1">Per guest per night · {inr(mealTotal)} for this stay</p>}
              {plan !== "EP" && split && <p className="text-xs text-gray-500 mt-1">Included in the gross tariff above</p>}
            </div>
          )}
          {rate === "" && !split && special.length > 0 && (
            <p className="text-xs text-indigo-700 bg-indigo-50 border border-indigo-200 rounded-lg p-2">
              Calendar rates: {special.map((x) => `${x.date.slice(8)}/${x.date.slice(5, 7)} ${x.kind === "weekend" ? "weekend" : x.kind === "dynamic" ? `smart ${x.label ?? ""}` : x.label || "special"} ${inr(x.rate)}`).join(" · ")}
            </p>
          )}
          {overCapacity && (
            <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-2">
              This room type fits {type!.maxAdults} adults and {type!.maxChildren} children. Add an extra bed or choose a bigger room.
            </p>
          )}

          {/* Guest */}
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
              <div className="sm:col-span-2 text-sm font-medium text-gray-700">
                ID photo <span className="font-normal text-gray-500">(optional · front and back)</span>
                <IdPhotoPicker photos={idPhotos} onChange={setIdPhotos} disabled={saving} />
              </div>
              <label className="text-sm font-medium text-gray-700">
                Email
                <input type="email" className={`${input} mt-1`} value={guest.email} onChange={(e) => setGuest({ ...guest, email: e.target.value })} />
              </label>
              <label className="text-sm font-medium text-gray-700">
                Address / city
                <input className={`${input} mt-1`} value={guest.address} onChange={(e) => setGuest({ ...guest, address: e.target.value })} maxLength={300} />
              </label>
            </div>
          </div>

          <ForeignFields value={foreign} onChange={setForeign} />

          {/* Source + advance */}
          <div className="border-t pt-4 grid sm:grid-cols-3 gap-3">
            {!walkIn && (
              <label className="text-sm font-medium text-gray-700">
                Booked via
                <select className={`${input} mt-1`} value={source} onChange={(e) => setSource(e.target.value)}>
                  {SOURCES.filter((s) => s.value !== "WALK_IN").map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                </select>
              </label>
            )}
            <label className="text-sm font-medium text-gray-700">
              Advance paid (₹)
              <input type="number" min={0} className={`${input} mt-1`} value={advance.amount} onChange={(e) => setAdvance({ ...advance, amount: e.target.value })} placeholder="0" />
            </label>
            <label className="text-sm font-medium text-gray-700">
              Paid by
              <select className={`${input} mt-1`} value={advance.method} onChange={(e) => setAdvance({ ...advance, method: e.target.value })}>
                {PAY_METHODS.map((m) => <option key={m} value={m}>{m}</option>)}
              </select>
            </label>
          </div>
          <label className="block text-sm font-medium text-gray-700">
            Notes
            <textarea className={`${input} mt-1 resize-none`} rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} placeholder="Early check-in, extra pillow, company name…" />
          </label>
        </div>

        <div className="sticky bottom-0 bg-white border-t px-5 py-3 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-gray-600">
            {nights > 0 && split ? (
              <>
                {nights} night{nights === 1 ? "" : "s"} × {inr(grossNum)} = <b className="text-gray-900">{inr(grossNum * nights)}</b> <span className="text-xs">with GST{bedsPerNight > 0 ? " + extra beds" : ""}</span>
              </>
            ) : nights > 0 && perNight > 0 ? (
              <>
                {nights} night{nights === 1 ? "" : "s"} · avg {inr(perNight)} = <b className="text-gray-900">{inr(estimate)}</b> <span className="text-xs">+ GST if on</span>
              </>
            ) : (
              "Choose a room"
            )}
          </p>
          <div className="flex gap-2">
            <button type="button" onClick={onClose} className={btnSoft}>Cancel</button>
            <button disabled={saving || !roomId} className={btnPrimary}>{saving ? "Saving..." : walkIn ? "Check in now" : "Confirm booking"}</button>
          </div>
        </div>
      </form>
    </div>
  );
}
