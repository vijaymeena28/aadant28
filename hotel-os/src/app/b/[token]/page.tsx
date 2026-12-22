"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { toast } from "sonner";
import { BedDouble, Camera, Clock, MapPin, Minus, Phone, Plus, ShieldCheck, Users, X } from "lucide-react";
import { ID_TYPES, addDaysKey, inr, input, shortDate } from "@/lib/hotel/ui";
import { idPhotoDataUrl } from "@/lib/hotel/photo";
import { MAX_ID_PHOTOS } from "@/lib/hotel/id-photos";
import { MEAL_LABEL, type MealPlan } from "@/lib/hotel/meal-plans";
import { NO_TAX, roomTax, type TaxSettings } from "@/lib/hotel/tax";
import { advanceFor } from "@/lib/hotel/site-rules";
import { RoomPortal } from "./room-portal";

// Booking QR (reception) scan karke customer khud booking request bhejta hai (bina login).
// "May I help you?" room QR: guest ruka ho toh Room page (room-portal.tsx), khaali room mein reception ka message.
// Hotel confirm karega — tab tak room pakka nahi.

interface RoomTypeInfo {
  id: string;
  name: string;
  description: string | null;
  amenities: string[];
  maxAdults: number;
  maxChildren: number;
  rate: number;
  freeRooms: { id: string; number: string; floor: string | null }[];
  quote: { nights: number; room: number; taxPercent: number; tax: number; total: number } | null;
  // Meal plans — har guest har raat ka extra (EP hamesha)
  mealPlans?: { plan: MealPlan; rate: number }[];
}

interface Info {
  hotel: { name: string; property: string; logo: string | null; address: string; phone: string | null; checkInTime: string; checkOutTime: string; tax?: TaxSettings };
  today: string;
  checkIn: string;
  checkOut: string;
  dateError: string | null;
  room: { id: string; number: string; roomTypeId: string; occupied: boolean } | null;
  roomTypes: RoomTypeInfo[];
  // Hotel ki website se: advance dete hi booking pakki (owner ne chalu kiya ho) — warna null
  instant?: { percent: number; policy: string | null; holdMinutes: number } | null;
}

const label = "block text-sm font-medium text-gray-700";
// Guest 2, 3… ka card
type CardGuest = { name: string; idType: string; idNumber: string };
// Sab photos milake ek request mein — server 4.5 MB tak leta hai
const MAX_TOTAL_CHARS = 4_000_000;

// Adults / Children — phone pe type karne ki jagah − / + (khaali karte hi 1 nahi ho jaata)
function Stepper({ value, min, max, onChange, name }: { value: number; min: number; max: number; onChange: (v: number) => void; name: string }) {
  const btn = "w-11 h-11 rounded-xl border border-[#9CC4F0] text-[#1558B0] flex items-center justify-center disabled:opacity-40 disabled:border-gray-200 disabled:text-gray-400";
  return (
    <div className="mt-1 flex items-center gap-2">
      <button type="button" className={btn} onClick={() => onChange(Math.max(min, value - 1))} disabled={value <= min} aria-label={`Fewer ${name}`}>
        <Minus className="w-4 h-4" aria-hidden="true" />
      </button>
      <span className="flex-1 text-center text-lg font-bold text-gray-900" aria-live="polite">{value}</span>
      <button type="button" className={btn} onClick={() => onChange(Math.min(max, value + 1))} disabled={value >= max} aria-label={`More ${name}`}>
        <Plus className="w-4 h-4" aria-hidden="true" />
      </button>
    </div>
  );
}

export default function GuestBookingPage() {
  const { token } = useParams<{ token: string }>();
  const router = useRouter();
  const [info, setInfo] = useState<Info | null>(null);
  const [notFound, setNotFound] = useState<string | null>(null);
  const [checkIn, setCheckIn] = useState("");
  const [checkOut, setCheckOut] = useState("");
  const [adults, setAdults] = useState(2);
  const [children, setChildren] = useState(0);
  const [typeId, setTypeId] = useState("");
  const [roomId, setRoomId] = useState("");
  const [mealPlan, setMealPlan] = useState<MealPlan>("EP");
  const [g, setG] = useState({ name: "", phone: "", email: "", address: "", idType: "AADHAAR", idNumber: "", notes: "" });
  // Guest 2, 3… (adults) aur bachhe — ginti ke hisaab se apne aap
  const [otherAdults, setOtherAdults] = useState<CardGuest[]>([]);
  const [kids, setKids] = useState<CardGuest[]>([]);
  // owner: "me" = Guest 1, "a0".. = otherAdults[n], "k0".. = kids[n] — ginti badle toh bhi photo apne guest ke saath
  const [photos, setPhotos] = useState<{ data: string; owner: string }[]>([]);
  // Kis guest ki photo abhi padh rahe hain
  const [photoBusy, setPhotoBusy] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  // Website ke "Book this room" se aaya room type (?type=) — list aate hi ek baar chuno
  const [wantType, setWantType] = useState("");

  // Website ki tareekh wali patti se: ?checkIn=&checkOut=&type= (galat ho toh server apni default tareekh dega)
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const day = /^\d{4}-\d{2}-\d{2}$/;
    const ci = q.get("checkIn") ?? "";
    const co = q.get("checkOut") ?? "";
    if (day.test(ci) && day.test(co) && co > ci) {
      setCheckIn(ci);
      setCheckOut(co);
    }
    setWantType(q.get("type") ?? "");
  }, []);

  // Dates badle → khaali rooms aur daam dobara
  useEffect(() => {
    let stale = false;
    const q = checkIn && checkOut ? `?checkIn=${checkIn}&checkOut=${checkOut}` : "";
    fetch(`/hotel/api/public/booking/${token}${q}`)
      .then((r) => r.json())
      .then((j) => {
        if (stale) return;
        if (!j.success) return setNotFound(j.error || "This booking link is not active");
        setInfo(j.data);
        if (!checkIn) {
          setCheckIn(j.data.checkIn);
          setCheckOut(j.data.checkOut);
        }
      })
      .catch(() => !stale && toast.error("Could not load. Check your internet."));
    return () => {
      stale = true;
    };
  }, [token, checkIn, checkOut]);

  const type = info?.roomTypes.find((t) => t.id === typeId);
  useEffect(() => {
    if (!wantType || !info) return;
    if (info.roomTypes.some((t) => t.id === wantType)) setTypeId(wantType);
    setWantType("");
  }, [wantType, info]);
  // Chuna hua room ab khaali nahi (dates badli) — hata do
  useEffect(() => {
    if (roomId && type && !type.freeRooms.some((r) => r.id === roomId)) setRoomId("");
  }, [type, roomId]);

  // Ek ya kai photos ek saath (gallery se), aage-peeche dono bhi
  const onPhoto = async (owner: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (!files.length) return;
    if (files.some((f) => !f.type.startsWith("image/"))) return toast.error("Please choose photos only");
    const room = MAX_ID_PHOTOS - photos.length;
    if (files.length > room) toast.error(`You can add up to ${MAX_ID_PHOTOS} ID photos in all`);
    setPhotoBusy(owner);
    try {
      const next = [...photos];
      for (const f of files.slice(0, room)) {
        // Chhoti — 20 photos bhi ek saath jaa sakein, akshar phir bhi saaf
        const url = await idPhotoDataUrl(f, 1000, 0.72);
        if (next.reduce((n, p) => n + p.data.length, 0) + url.length > MAX_TOTAL_CHARS) {
          toast.error("These photos are too large together. Please send fewer photos.");
          break;
        }
        next.push({ data: url, owner });
      }
      setPhotos(next);
    } catch {
      toast.error("Could not read this photo. Please try another one.");
    } finally {
      setPhotoBusy(null);
    }
  };

  // Ginti badli — utne hi cards (purane bhare hue bache rahein); hate hue guests ki photos bhi hatao
  useEffect(() => {
    const blank = (): CardGuest => ({ name: "", idType: "AADHAAR", idNumber: "" });
    const fit = (list: CardGuest[], n: number) => (list.length === n ? list : list.length > n ? list.slice(0, n) : [...list, ...Array.from({ length: n - list.length }, blank)]);
    setOtherAdults((l) => fit(l, Math.max(0, adults - 1)));
    setKids((l) => fit(l, children));
    setPhotos((p) =>
      p.filter((x) => x.owner === "me" || (x.owner[0] === "a" ? Number(x.owner.slice(1)) < adults - 1 : Number(x.owner.slice(1)) < children))
    );
  }, [adults, children]);

  // Ek guest ki photos + "add" button
  const photoPicker = (owner: string, who: string) => {
    const mine = photos.map((p, i) => ({ ...p, i })).filter((p) => p.owner === owner);
    return (
      <div>
        {mine.length > 0 && (
          <div className="mt-2 grid grid-cols-3 gap-2">
            {mine.map((p, n) => (
              <div key={p.i} className="relative rounded-lg border overflow-hidden bg-gray-50">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.data} alt={`${who} ID ${n + 1}`} className="w-full h-24 object-cover" />
                <button type="button" onClick={() => setPhotos(photos.filter((_, j) => j !== p.i))} aria-label={`Remove ${who} ID photo ${n + 1}`}
                  className="absolute right-1 top-1 w-7 h-7 rounded-full bg-white/90 border flex items-center justify-center text-gray-700">
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        )}
        {photos.length < MAX_ID_PHOTOS && (
          <label className="mt-2 flex items-center justify-center gap-2 h-12 rounded-xl border-2 border-dashed text-sm font-medium cursor-pointer border-[#9CC4F0] text-[#1558B0]">
            {mine.length ? <Plus className="w-4 h-4" aria-hidden="true" /> : <Camera className="w-4 h-4" aria-hidden="true" />}
            {photoBusy === owner ? "Reading photo…" : mine.length ? "Add back side / another photo" : "Take or upload ID photo"}
            <input type="file" accept="image/*" multiple onChange={(e) => onPhoto(owner, e)} disabled={photoBusy !== null} className="hidden" />
          </label>
        )}
      </div>
    );
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!type) return toast.error("Please choose a room type");
    if (!photos.some((p) => p.owner === "me")) return toast.error("Please add the ID photo of guest 1");
    const noPhoto = otherAdults.findIndex((_, i) => !photos.some((p) => p.owner === `a${i}`));
    if (noPhoto >= 0) return toast.error(`Please add the ID photo of guest ${noPhoto + 2}`);
    // Server ko: Guest 2.. = adults pehle, phir bachhe; photo ka guest number usi kram mein
    const otherGuests = [...otherAdults.map((x) => ({ ...x, child: false })), ...kids.map((x) => ({ ...x, child: true, idType: x.idNumber ? x.idType : "" }))];
    const guestNo = (owner: string) => (owner === "me" ? 0 : owner[0] === "a" ? Number(owner.slice(1)) + 1 : otherAdults.length + Number(owner.slice(1)) + 1);
    const idPhotos = photos.map((p) => ({ data: p.data, guest: guestNo(p.owner) }));
    setSending(true);
    try {
      const res = await fetch(`/hotel/api/public/booking/${token}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ checkIn, checkOut, adults, children, roomTypeId: type.id, roomId: roomId || null, ...g, otherGuests, idPhotos, mealPlan: plan }),
      });
      const j = await res.json();
      if (!j.success) {
        toast.error(j.error);
        setSending(false);
        return;
      }
      if (j.data.notice) toast.message(j.data.notice, { duration: 9000 });
      router.push(`/s/${j.data.token}${j.data.pay ? "?pay=1" : ""}`);
    } catch {
      toast.error("Could not send. Check your internet and try again.");
      setSending(false);
    }
  };

  if (notFound) {
    return (
      <main className="min-h-screen bg-[#F6FAFF] flex items-center justify-center p-6 text-center">
        <div>
          <BedDouble className="w-12 h-12 mx-auto text-gray-300 mb-3" strokeWidth={1.5} aria-hidden="true" />
          <p className="text-gray-700">{notFound}</p>
        </div>
      </main>
    );
  }
  if (!info) {
    return <main className="min-h-screen bg-[#F6FAFF] flex items-center justify-center text-gray-500">Loading…</main>;
  }

  const h = info.hotel;

  // "May I help you?" room QR — guest ruka hai toh Room page, warna reception ka message
  if (info.room?.occupied) return <RoomPortal token={token} />;
  if (info.room) {
    return (
      <main className="min-h-screen bg-[#F6FAFF] flex items-center justify-center p-6">
        <div className="bg-white rounded-2xl border border-[#D5E7FB] p-6 max-w-sm w-full text-center">
          <BedDouble className="w-10 h-10 mx-auto text-[#1E6FD9] mb-3" strokeWidth={1.5} aria-hidden="true" />
          <h1 className="text-xl font-bold text-gray-900">Room {info.room.number}</h1>
          <p className="text-gray-600 mt-1">{h.name}</p>
          <p className="text-sm text-gray-500 mt-4">There is no booking in this room right now. Please contact the reception.</p>
          {h.phone && (
            <a href={`tel:${h.phone}`} className="mt-4 flex items-center justify-center gap-2 h-12 rounded-xl bg-[#1E6FD9] text-white font-semibold">
              <Phone className="w-4 h-4" aria-hidden="true" /> Call reception
            </a>
          )}
        </div>
      </main>
    );
  }

  const tooMany = type && (adults > type.maxAdults || children > type.maxChildren);
  // Meal plan — room type badla aur woh plan wahan nahi toh EP
  const plans = type?.mealPlans ?? [{ plan: "EP" as MealPlan, rate: 0 }];
  const plan: MealPlan = plans.some((p) => p.plan === mealPlan) ? mealPlan : "EP";
  // Andaaza — room + meal plan → service charge + GST (server ke quote jaisa, owner ki setting se)
  const stay = type?.quote
    ? (() => {
        const q = type.quote;
        const meals = (plans.find((p) => p.plan === plan)?.rate ?? 0) * (adults + children) * q.nights;
        const t = roomTax(q.room + meals, q.nights, h.tax ?? NO_TAX);
        return { taxPercent: t.taxPercent, servicePercent: t.servicePercent, total: t.roomTotal };
      })()
    : null;
  // Website booking mein abhi dene wali rakam (server yahi dobara ginta hai) — null = saada request
  const payNow = info.instant && stay && !info.dateError ? advanceFor(stay.total, info.instant.percent) : null;

  return (
    <main className="min-h-screen bg-[#F6FAFF] pb-28">
      <header className="bg-[#0F2E57] text-white px-4 pt-6 pb-5">
        <div className="max-w-xl mx-auto flex items-center gap-3">
          {h.logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={h.logo} alt="" className="w-14 h-14 rounded-xl object-cover bg-white" />
          ) : (
            <span className="w-14 h-14 rounded-xl bg-white/10 flex items-center justify-center"><BedDouble className="w-7 h-7" aria-hidden="true" /></span>
          )}
          <div className="min-w-0">
            <h1 className="text-xl font-bold truncate">{h.name}</h1>
            {h.address && <p className="text-sm text-white/70 flex items-center gap-1"><MapPin className="w-3.5 h-3.5 shrink-0" aria-hidden="true" /> <span className="truncate">{h.address}</span></p>}
            <p className="text-xs text-white/60 flex items-center gap-1 mt-0.5"><Clock className="w-3.5 h-3.5" aria-hidden="true" /> Check-in {h.checkInTime} · Check-out {h.checkOutTime}</p>
          </div>
        </div>
      </header>

      <form onSubmit={submit} className="max-w-xl mx-auto px-4 space-y-4 -mt-2">
        {/* 1. Dates + log */}
        <section className="bg-white rounded-2xl border border-[#D5E7FB] p-4 mt-4">
          <h2 className="font-semibold text-gray-900 mb-3">1. When and how many</h2>
          <div className="grid grid-cols-2 gap-3">
            <label className={label}>
              Check-in
              <input type="date" className={`${input} mt-1`} value={checkIn} min={info.today} required
                onChange={(e) => {
                  setCheckIn(e.target.value);
                  if (checkOut <= e.target.value) setCheckOut(addDaysKey(e.target.value, 1));
                }} />
            </label>
            <label className={label}>
              Check-out
              <input type="date" className={`${input} mt-1`} value={checkOut} min={addDaysKey(checkIn || info.today, 1)} required onChange={(e) => setCheckOut(e.target.value)} />
            </label>
            <div className={label}>
              Adults
              <Stepper value={adults} min={1} max={20} onChange={setAdults} name="adults" />
            </div>
            <div className={label}>
              Children
              <Stepper value={children} min={0} max={20} onChange={setChildren} name="children" />
            </div>
          </div>
          {info.dateError && <p className="text-sm text-red-600 mt-2">{info.dateError}</p>}
        </section>

        {/* 2. Room */}
        <section className="bg-white rounded-2xl border border-[#D5E7FB] p-4">
          <h2 className="font-semibold text-gray-900 mb-3">2. Choose your room</h2>
          {info.roomTypes.length === 0 ? (
            <p className="text-sm text-gray-500">No rooms are listed yet. Please ask the reception.</p>
          ) : (
            <div className="space-y-3">
              {info.roomTypes.map((t) => {
                const full = t.freeRooms.length === 0;
                const fits = adults <= t.maxAdults && children <= t.maxChildren;
                const active = t.id === typeId;
                return (
                  <button
                    type="button"
                    key={t.id}
                    disabled={full || !!info.dateError}
                    onClick={() => {
                      setTypeId(t.id);
                      setRoomId("");
                    }}
                    aria-pressed={active}
                    className={`w-full text-left rounded-xl border-2 p-3 transition ${
                      active ? "border-[#1E6FD9] bg-[#E8F3FE]" : full ? "border-gray-200 bg-gray-50 opacity-60" : "border-gray-200 hover:border-[#9CC4F0]"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-semibold text-gray-900">{t.name}</p>
                        <p className="text-xs text-gray-500 flex items-center gap-1"><Users className="w-3.5 h-3.5" aria-hidden="true" /> Up to {t.maxAdults} adults, {t.maxChildren} children</p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="font-bold text-[#1558B0]">{inr(t.rate)}</p>
                        <p className="text-[11px] text-gray-500">per night</p>
                      </div>
                    </div>
                    {t.description && <p className="text-sm text-gray-600 mt-1">{t.description}</p>}
                    {t.amenities.length > 0 && <p className="text-xs text-gray-500 mt-1">{t.amenities.join(" · ")}</p>}
                    <p className={`text-xs font-medium mt-2 ${full ? "text-red-600" : "text-green-700"}`}>
                      {full ? "Not available on these dates" : `${t.freeRooms.length} room${t.freeRooms.length === 1 ? "" : "s"} free`}
                      {!full && !fits && <span className="text-amber-700"> · too small for {adults + children} guests</span>}
                    </p>
                  </button>
                );
              })}
            </div>
          )}

          {type && type.freeRooms.length > 0 && (
            <div className="mt-4">
              <p className={label}>Room number <span className="font-normal text-gray-500">(optional)</span></p>
              <div className="flex flex-wrap gap-2 mt-2">
                <button type="button" onClick={() => setRoomId("")} aria-pressed={!roomId}
                  className={`h-10 px-3 rounded-lg border text-sm font-medium ${!roomId ? "bg-[#1E6FD9] border-[#1E6FD9] text-white" : "bg-white"}`}>
                  Any room
                </button>
                {type.freeRooms.map((r) => (
                  <button type="button" key={r.id} onClick={() => setRoomId(r.id)} aria-pressed={roomId === r.id}
                    className={`min-w-12 h-10 px-3 rounded-lg border text-sm font-semibold ${roomId === r.id ? "bg-[#1E6FD9] border-[#1E6FD9] text-white" : "bg-white"}`}>
                    {r.number}
                  </button>
                ))}
              </div>
              <p className="text-xs text-gray-500 mt-1">The hotel may give you another room of the same type.</p>
              {/* Meal plan — is room type pe jo milte hain */}
              {plans.length > 1 && (
                <div className="mt-4">
                  <p className={label}>Meals</p>
                  <div className="grid gap-2 mt-2">
                    {plans.map((p) => (
                      <button type="button" key={p.plan} onClick={() => setMealPlan(p.plan)} aria-pressed={plan === p.plan}
                        className={`flex items-center justify-between gap-2 rounded-xl border-2 px-3 py-2.5 text-left text-sm ${plan === p.plan ? "border-[#1E6FD9] bg-[#E8F3FE]" : "border-gray-200"}`}>
                        <span className="font-medium text-gray-900">{MEAL_LABEL[p.plan]}</span>
                        <span className="text-gray-600 shrink-0">{p.plan === "EP" ? "Included" : `+${inr(p.rate)} / guest / night`}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
          {tooMany && (
            <p className="text-sm text-amber-700 mt-3">
              This room is for {type!.maxAdults} adults and {type!.maxChildren} children. You can still send the request — the hotel will tell you if an extra bed or a bigger room is needed.
            </p>
          )}
        </section>

        {/* 3. Guest details */}
        <section className="bg-white rounded-2xl border border-[#D5E7FB] p-4 space-y-3">
          <h2 className="font-semibold text-gray-900">3. Guest 1 — your details</h2>
          <label className={label}>
            Full name *
            <input className={`${input} mt-1`} value={g.name} onChange={(e) => setG({ ...g, name: e.target.value })} required maxLength={80} autoComplete="name" />
          </label>
          <label className={label}>
            Mobile number *
            <input className={`${input} mt-1`} value={g.phone} onChange={(e) => setG({ ...g, phone: e.target.value })} required inputMode="numeric" autoComplete="tel-national" placeholder="10-digit number" />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className={label}>
              ID proof *
              <select className={`${input} mt-1`} value={g.idType} onChange={(e) => setG({ ...g, idType: e.target.value })}>
                {ID_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
              </select>
            </label>
            <label className={label}>
              ID number *
              <input className={`${input} mt-1`} value={g.idNumber} onChange={(e) => setG({ ...g, idNumber: e.target.value })} required minLength={4} maxLength={40} />
            </label>
          </div>
          <div>
            <p className={label}>Photo of your ID *</p>
            <p className="text-xs text-gray-500">Front and back are fine too. Only the hotel staff can see ID photos.</p>
            {photoPicker("me", "Guest 1")}
          </div>
          <label className={label}>
            Email <span className="font-normal text-gray-500">(optional)</span>
            <input type="email" className={`${input} mt-1`} value={g.email} onChange={(e) => setG({ ...g, email: e.target.value })} autoComplete="email" />
          </label>
          <label className={label}>
            City / address <span className="font-normal text-gray-500">(optional)</span>
            <input className={`${input} mt-1`} value={g.address} onChange={(e) => setG({ ...g, address: e.target.value })} maxLength={300} />
          </label>
          <label className={label}>
            Anything we should know? <span className="font-normal text-gray-500">(optional)</span>
            <textarea rows={2} className={`${input} mt-1 resize-none`} value={g.notes} onChange={(e) => setG({ ...g, notes: e.target.value })} maxLength={300} placeholder="Early arrival, extra bed…" />
          </label>
        </section>

        {/* 4. Baaki guests — ginti ke hisaab se apne aap: adults (naam + ID + photo zaroori), phir bachhe (sirf naam) */}
        {adults + children > 1 && (
          <section className="bg-white rounded-2xl border border-[#D5E7FB] p-4 space-y-3">
            <div>
              <h2 className="font-semibold text-gray-900">4. Other guests</h2>
              <p className="text-sm text-gray-500 mt-0.5">Details of everyone staying. For children only the name is needed.</p>
            </div>
            {otherAdults.map((o, i) => {
              const n = i + 2;
              const set = (patch: Partial<CardGuest>) => setOtherAdults(otherAdults.map((x, j) => (j === i ? { ...x, ...patch } : x)));
              return (
                <div key={`a${i}`} className="rounded-xl border border-gray-200 p-3 space-y-3">
                  <p className="font-semibold text-gray-900">Guest {n}</p>
                  <label className={label}>
                    Full name *
                    <input className={`${input} mt-1`} value={o.name} onChange={(e) => set({ name: e.target.value })} required minLength={2} maxLength={80} />
                  </label>
                  <div className="grid grid-cols-2 gap-3">
                    <label className={label}>
                      ID proof *
                      <select className={`${input} mt-1`} value={o.idType} onChange={(e) => set({ idType: e.target.value })}>
                        {ID_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                      </select>
                    </label>
                    <label className={label}>
                      ID number *
                      <input className={`${input} mt-1`} value={o.idNumber} onChange={(e) => set({ idNumber: e.target.value })} required minLength={4} maxLength={40} />
                    </label>
                  </div>
                  <div>
                    <p className={label}>ID photo *</p>
                    {photoPicker(`a${i}`, `Guest ${n}`)}
                  </div>
                </div>
              );
            })}
            {kids.map((o, i) => {
              const n = otherAdults.length + i + 2;
              const set = (patch: Partial<CardGuest>) => setKids(kids.map((x, j) => (j === i ? { ...x, ...patch } : x)));
              return (
                <div key={`k${i}`} className="rounded-xl border border-gray-200 p-3 space-y-3">
                  <p className="font-semibold text-gray-900">Guest {n} <span className="font-normal text-gray-500 text-sm">(child)</span></p>
                  <label className={label}>
                    Full name *
                    <input className={`${input} mt-1`} value={o.name} onChange={(e) => set({ name: e.target.value })} required minLength={2} maxLength={80} />
                  </label>
                  <div className="grid grid-cols-2 gap-3">
                    <label className={label}>
                      ID proof <span className="font-normal text-gray-500">(optional)</span>
                      <select className={`${input} mt-1`} value={o.idType} onChange={(e) => set({ idType: e.target.value })}>
                        {ID_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                      </select>
                    </label>
                    <label className={label}>
                      ID number
                      <input className={`${input} mt-1`} value={o.idNumber} onChange={(e) => set({ idNumber: e.target.value })} maxLength={40} />
                    </label>
                  </div>
                  <div>
                    <p className={label}>ID photo <span className="font-normal text-gray-500">(optional)</span></p>
                    {photoPicker(`k${i}`, `Guest ${n}`)}
                  </div>
                </div>
              );
            })}
          </section>
        )}

        {/* DPDP — data lete waqt jaankari: kise, kyun, ID photo kab hatti hai. Privacy Policy root domain pe (saada <a>) */}
        <p className="text-xs text-gray-500 text-center">
          Your details and ID photo go to {h.name} for your stay and its guest register. The ID photo is deleted 30 days after check-out.{" "}
          <a href="/privacy" target="_blank" rel="noopener" className="underline">
            Privacy Policy
          </a>
        </p>

        {/* Website booking: advance dete hi room pakka */}
        {payNow !== null && (
          <section className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900" id="instant-info">
            <p className="font-semibold flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" /> Pay {inr(payNow)} now and your room is confirmed
            </p>
            <p className="mt-1 text-emerald-800">
              {stay && payNow < stay.total ? `The rest (${inr(Math.round((stay.total - payNow) * 100) / 100)}) is paid at the hotel. ` : ""}
              We hold the room for {info.instant!.holdMinutes} minutes while you pay.
            </p>
            {info.instant!.policy && <p className="mt-2 text-xs text-emerald-800 whitespace-pre-line">{info.instant!.policy}</p>}
          </section>
        )}

        {h.phone && (
          <p className="text-center text-sm text-gray-500">
            Need help? <a href={`tel:${h.phone}`} className="text-[#1558B0] font-medium inline-flex items-center gap-1"><Phone className="w-3.5 h-3.5" aria-hidden="true" /> Call the reception</a>
          </p>
        )}

        {/* Neeche hisaab + bhejo */}
        <div className="fixed bottom-0 inset-x-0 bg-white border-t shadow-[0_-8px_24px_-16px_rgba(15,46,87,0.4)]">
          <div className="max-w-xl mx-auto px-4 py-3 flex items-center gap-3">
            <div className="min-w-0 flex-1 text-sm">
              {type?.quote && stay ? (
                <>
                  <p className="font-bold text-gray-900 text-base">{inr(stay.total)}</p>
                  <p className="text-xs text-gray-500 truncate">
                    {type.name} · {type.quote.nights} night{type.quote.nights === 1 ? "" : "s"} ({shortDate(checkIn)} → {shortDate(checkOut)})
                    {plan !== "EP" ? ` · ${MEAL_LABEL[plan]}` : ""}
                    {stay.servicePercent > 0 ? ` · incl. ${stay.servicePercent}% service charge` : ""}
                    {stay.taxPercent > 0 ? ` · incl. ${stay.taxPercent}% GST` : ""}
                  </p>
                </>
              ) : (
                <p className="text-gray-500">Choose a room to see the price</p>
              )}
            </div>
            <button disabled={sending || !type || !!info.dateError}
              className="h-12 px-5 rounded-xl bg-[#1E6FD9] hover:bg-[#1558B0] disabled:bg-[#9CC4F0] text-white font-semibold shrink-0">
              {sending ? (payNow !== null ? "Holding your room…" : "Sending…") : payNow !== null ? `Pay ${inr(payNow)} & book` : "Send request"}
            </button>
          </div>
        </div>
      </form>
    </main>
  );
}
