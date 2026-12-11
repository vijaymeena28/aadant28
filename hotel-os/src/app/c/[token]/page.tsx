"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { toast } from "sonner";
import { BedDouble, Camera, CircleCheck, Plus, X } from "lucide-react";
import { ID_TYPES, input, shortDate } from "@/lib/hotel/ui";
import { idPhotoDataUrl } from "@/lib/hotel/photo";
import { MAX_ID_PHOTOS } from "@/lib/hotel/id-photos";

// Pre check-in — booking ke baad guest ka link. Aane se pehle ID + saath ke guests + aane ka samay.
// Guests ki ginti booking se; utne hi card apne aap.

interface Info {
  hotel: { name: string; logo: string | null; checkInTime: string };
  bookingNumber: string;
  status: string;
  checkIn: string;
  checkOut: string;
  roomType: string;
  adults: number;
  children: number;
  guestName: string;
  done: boolean;
  arrivalTime: string | null;
  idType: string | null;
  idLast4: string | null;
  photos: number;
}
type Card = { name: string; idType: string; idNumber: string };

const label = "block text-sm font-medium text-gray-700";
// Sab photos milake ek request mein — server 4.5 MB tak leta hai
const MAX_TOTAL_CHARS = 4_000_000;

export default function PreCheckinPage() {
  const { token } = useParams<{ token: string }>();
  const [info, setInfo] = useState<Info | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [me, setMe] = useState({ idType: "AADHAAR", idNumber: "" });
  const [adults, setAdults] = useState<Card[]>([]);
  const [kids, setKids] = useState<Card[]>([]);
  const [arrival, setArrival] = useState("");
  // owner: "me" / "a0".. / "k0".. — photo apne guest ke saath
  const [photos, setPhotos] = useState<{ data: string; owner: string }[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);

  useEffect(() => {
    fetch(`/hotel/api/public/checkin/${token}`)
      .then((r) => r.json())
      .then((j) => {
        if (!j.success) return setError(j.error || "This link is not valid");
        const d: Info = j.data;
        setInfo(d);
        const blank = () => ({ name: "", idType: "AADHAAR", idNumber: "" });
        setAdults(Array.from({ length: Math.max(0, d.adults - 1) }, blank));
        setKids(Array.from({ length: d.children }, blank));
        if (d.idType) setMe((m) => ({ ...m, idType: d.idType! }));
        if (d.arrivalTime) setArrival(d.arrivalTime);
      })
      .catch(() => setError("Could not load. Check your internet."));
  }, [token]);

  const onPhoto = async (owner: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (!files.length) return;
    if (files.some((f) => !f.type.startsWith("image/"))) return toast.error("Please choose photos only");
    const room = MAX_ID_PHOTOS - photos.length;
    if (files.length > room) toast.error(`You can add up to ${MAX_ID_PHOTOS} ID photos in all`);
    setBusy(owner);
    try {
      const next = [...photos];
      for (const f of files.slice(0, room)) {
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
      setBusy(null);
    }
  };

  const picker = (owner: string, who: string) => {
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
            {busy === owner ? "Reading photo…" : mine.length ? "Add back side / another photo" : "Take or upload ID photo"}
            <input type="file" accept="image/*" multiple onChange={(e) => onPhoto(owner, e)} disabled={busy !== null} className="hidden" />
          </label>
        )}
      </div>
    );
  };

  const card = (o: Card, i: number, kind: "a" | "k") => {
    const n = kind === "a" ? i + 2 : adults.length + i + 2;
    const list = kind === "a" ? adults : kids;
    const set = (patch: Partial<Card>) => (kind === "a" ? setAdults : setKids)(list.map((x, j) => (j === i ? { ...x, ...patch } : x)));
    return (
      <div key={`${kind}${i}`} className="rounded-xl border border-gray-200 p-3 space-y-3">
        <p className="font-semibold text-gray-900">Guest {n}{kind === "k" && <span className="font-normal text-gray-500 text-sm"> (child)</span>}</p>
        <label className={label}>
          Full name *
          <input className={`${input} mt-1`} value={o.name} onChange={(e) => set({ name: e.target.value })} required minLength={2} maxLength={80} />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className={label}>
            ID proof {kind === "a" ? "*" : <span className="font-normal text-gray-500">(optional)</span>}
            <select className={`${input} mt-1`} value={o.idType} onChange={(e) => set({ idType: e.target.value })}>
              {ID_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
            </select>
          </label>
          <label className={label}>
            ID number{kind === "a" ? " *" : ""}
            <input className={`${input} mt-1`} value={o.idNumber} onChange={(e) => set({ idNumber: e.target.value })} required={kind === "a"} minLength={kind === "a" ? 4 : undefined} maxLength={40} />
          </label>
        </div>
        <div>
          <p className={label}>ID photo {kind === "a" ? "*" : <span className="font-normal text-gray-500">(optional)</span>}</p>
          {picker(`${kind}${i}`, `Guest ${n}`)}
        </div>
      </div>
    );
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!photos.some((p) => p.owner === "me")) return toast.error("Please add your ID photo");
    const noPhoto = adults.findIndex((_, i) => !photos.some((p) => p.owner === `a${i}`));
    if (noPhoto >= 0) return toast.error(`Please add the ID photo of guest ${noPhoto + 2}`);
    const otherGuests = [...adults.map((x) => ({ ...x, child: false })), ...kids.map((x) => ({ ...x, child: true, idType: x.idNumber ? x.idType : "" }))];
    const guestNo = (o: string) => (o === "me" ? 0 : o[0] === "a" ? Number(o.slice(1)) + 1 : adults.length + Number(o.slice(1)) + 1);
    setSending(true);
    try {
      const res = await fetch(`/hotel/api/public/checkin/${token}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...me, otherGuests, arrivalTime: arrival, idPhotos: photos.map((p) => ({ data: p.data, guest: guestNo(p.owner) })) }),
      });
      const j = await res.json();
      if (!j.success) throw new Error(j.error);
      setSent(true);
      window.scrollTo({ top: 0 });
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : "Could not send. Please try again.");
    } finally {
      setSending(false);
    }
  };

  if (error) return <main className="min-h-screen bg-[#F6FAFF] flex items-center justify-center p-6 text-center text-gray-700">{error}</main>;
  if (!info) return <main className="min-h-screen bg-[#F6FAFF] flex items-center justify-center text-gray-500">Loading…</main>;
  const h = info.hotel;

  const header = (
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
          <p className="text-sm text-white/70">Online check-in · {info.bookingNumber}</p>
        </div>
      </div>
    </header>
  );

  // Pehle hi ho gaya / booking chalu nahi
  if (sent || info.status !== "RESERVED" || info.done) {
    const msg = sent || info.done
      ? `Thank you, ${info.guestName.split(" ")[0]}! Your details are with the hotel. At the reception you only need to collect your key.`
      : info.status === "CHECKED_IN" ? "You are already checked in. Enjoy your stay!" : "This booking is not active. Please contact the hotel.";
    return (
      <main className="min-h-screen bg-[#F6FAFF]">
        {header}
        <div className="max-w-xl mx-auto px-4 mt-6 bg-white rounded-2xl border border-[#D5E7FB] p-6 text-center">
          {(sent || info.done) && <CircleCheck className="w-12 h-12 mx-auto text-emerald-500 mb-2" aria-hidden="true" />}
          <p className="text-gray-800">{msg}</p>
          {(sent || info.done) && info.status === "RESERVED" && (
            <>
              <p className="text-sm text-gray-500 mt-3">{info.roomType} · {shortDate(info.checkIn)} → {shortDate(info.checkOut)} · check-in from {h.checkInTime}</p>
              {!sent && <button onClick={() => setInfo({ ...info, done: false })} className="mt-4 text-sm text-[#1558B0] underline">Change my details</button>}
            </>
          )}
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#F6FAFF] pb-10">
      {header}
      <form onSubmit={submit} className="max-w-xl mx-auto px-4 space-y-4 mt-4">
        <section className="bg-white rounded-2xl border border-[#D5E7FB] p-4 text-sm text-gray-700">
          <p className="font-semibold text-gray-900">{info.roomType}</p>
          <p>{shortDate(info.checkIn)} → {shortDate(info.checkOut)} · {info.adults} adult{info.adults === 1 ? "" : "s"}{info.children ? `, ${info.children} child${info.children === 1 ? "" : "ren"}` : ""}</p>
          <p className="text-gray-500 mt-1">Fill this before you arrive and skip the paperwork at the reception. Only the hotel staff can see your ID.</p>
        </section>

        <section className="bg-white rounded-2xl border border-[#D5E7FB] p-4 space-y-3">
          <h2 className="font-semibold text-gray-900">Guest 1 — {info.guestName}</h2>
          <div className="grid grid-cols-2 gap-3">
            <label className={label}>
              ID proof *
              <select className={`${input} mt-1`} value={me.idType} onChange={(e) => setMe({ ...me, idType: e.target.value })}>
                {ID_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
              </select>
            </label>
            <label className={label}>
              ID number *
              <input className={`${input} mt-1`} value={me.idNumber} onChange={(e) => setMe({ ...me, idNumber: e.target.value })} required minLength={4} maxLength={40}
                placeholder={info.idLast4 ? `…${info.idLast4}` : ""} />
            </label>
          </div>
          <div>
            <p className={label}>Photo of your ID *</p>
            <p className="text-xs text-gray-500">Front and back are fine too.</p>
            {picker("me", "Guest 1")}
          </div>
        </section>

        {adults.length + kids.length > 0 && (
          <section className="bg-white rounded-2xl border border-[#D5E7FB] p-4 space-y-3">
            <div>
              <h2 className="font-semibold text-gray-900">Other guests</h2>
              <p className="text-sm text-gray-500">Everyone staying in the room. For children only the name is needed.</p>
            </div>
            {adults.map((o, i) => card(o, i, "a"))}
            {kids.map((o, i) => card(o, i, "k"))}
          </section>
        )}

        <section className="bg-white rounded-2xl border border-[#D5E7FB] p-4">
          <label className={label}>
            What time will you arrive? <span className="font-normal text-gray-500">(optional)</span>
            <input type="time" className={`${input} mt-1`} value={arrival} onChange={(e) => setArrival(e.target.value)} />
          </label>
          <p className="text-xs text-gray-500 mt-1">Check-in from {h.checkInTime}.</p>
        </section>

        {/* DPDP — data lete waqt jaankari: kise, kyun, ID photo kab hatti hai. Privacy Policy root domain pe (saada <a>) */}
        <p className="text-xs text-gray-500 text-center">
          Your details and ID photo go to {h.name} for your stay and its guest register. The ID photo is deleted 30 days after check-out.{" "}
          <a href="/privacy" target="_blank" rel="noopener" className="underline">
            Privacy Policy
          </a>
        </p>

        <button disabled={sending || busy !== null} className="w-full h-12 rounded-xl bg-[#1E6FD9] hover:bg-[#1558B0] disabled:bg-[#9CC4F0] text-white font-semibold">
          {sending ? "Sending…" : "Complete check-in"}
        </button>
      </form>
    </main>
  );
}
