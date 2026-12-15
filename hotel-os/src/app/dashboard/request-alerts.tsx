"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { BellRing } from "lucide-react";
import { usePolling } from "@/lib/use-polling";

// Naya kaam (QR booking request / "advance de diya" / room service order) — har dashboard page pe
// zor ki ghanti har 5 second, jab tak koi Accept na kare. Bada popup bhi tab tak.
// Ginti event se sidebar aur Bookings tab tak jaati hai.

export const REQUESTS_EVENT = "hotelos:requests";
// ota = OTA site pe room ki ginti badalni baaki (Booking.com / MMT, haath se)
export type RequestCounts = { pending: number; toConfirm: number; service: number; discounts?: number; tickets?: number; stockLow?: number; ota?: number };

const SOUND_KEY = "hotelos-sound";
const RING_EVERY_MS = 5000;

// Ek hi AudioContext — browser pehli click ke baad hi aawaz chalne deta hai
let audio: AudioContext | null = null;
function ctx() {
  if (!audio) {
    const C = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    audio = new C();
  }
  return audio;
}

// Tez alarm — teen lambi tone (upar-neeche), ~1.6 sec
function ring() {
  try {
    const c = ctx();
    if (c.state !== "running") return false;
    const master = c.createGain();
    master.gain.value = 0.9;
    master.connect(c.destination);
    [988, 740, 988, 740, 988].forEach((freq, i) => {
      const osc = c.createOscillator();
      const g = c.createGain();
      osc.type = "square";
      osc.frequency.value = freq;
      osc.connect(g);
      g.connect(master);
      const t = c.currentTime + i * 0.32;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.6, t + 0.02);
      g.gain.setValueAtTime(0.6, t + 0.24);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
      osc.start(t);
      osc.stop(t + 0.31);
    });
    navigator.vibrate?.([400, 150, 400, 150, 400]);
    return true;
  } catch {
    return false;
  }
}

// bookings = front desk (booking requests), service = room service, discounts = discount manzoor kar sakta hai
export function RequestAlerts({ bookings, service, discounts = false }: { bookings: boolean; service: boolean; discounts?: boolean }) {
  const router = useRouter();
  const [counts, setCounts] = useState<RequestCounts>({ pending: 0, toConfirm: 0, service: 0, discounts: 0 });
  const [soundOn, setSoundOn] = useState(false);
  const [needTap, setNeedTap] = useState(false);
  const first = useRef(true);

  // Pehle "Sound on" kiya tha — page khulte hi pehli click/tap pe aawaz chalu
  useEffect(() => {
    let wanted = false;
    try {
      wanted = localStorage.getItem(SOUND_KEY) === "1";
    } catch {}
    if (!wanted) return;
    setSoundOn(true);
    const resume = () => {
      ctx().resume().then(() => setNeedTap(false)).catch(() => {});
    };
    resume();
    setNeedTap(true);
    window.addEventListener("pointerdown", resume, { once: true });
    window.addEventListener("keydown", resume, { once: true });
    return () => {
      window.removeEventListener("pointerdown", resume);
      window.removeEventListener("keydown", resume);
    };
  }, []);

  const enableSound = async () => {
    try {
      await ctx().resume();
      localStorage.setItem(SOUND_KEY, "1");
    } catch {}
    setSoundOn(true);
    setNeedTap(false);
    ring();
  };

  const check = async () => {
    const get = async (url: string) => {
      const res = await fetch(url);
      const j = res.ok ? await res.json().catch(() => null) : null;
      return j?.success ? j.data : null;
    };
    const [b, s, d, t, k, o] = await Promise.all([
      bookings ? get("/hotel/api/booking-requests?count=1") : null,
      service ? get("/hotel/api/service-requests?count=1") : null,
      discounts ? get("/hotel/api/discount-requests?count=1") : null,
      service ? get("/hotel/api/maintenance?count=1") : null,
      service ? get("/hotel/api/stock?count=1") : null,
      bookings ? get("/hotel/api/ota-counts?count=1") : null,
    ]);
    const next: RequestCounts = {
      pending: b?.pending ?? 0,
      toConfirm: b?.toConfirm ?? 0,
      service: s?.pending ?? 0,
      discounts: d?.pending ?? 0,
      // Sirf badge — ghanti nahi
      tickets: t?.open ?? 0,
      stockLow: k?.low ?? 0,
      ota: o?.pending ?? 0,
    };
    setCounts(next);
    window.dispatchEvent(new CustomEvent<RequestCounts>(REQUESTS_EVENT, { detail: next }));
  };
  usePolling(check, 10000, { hiddenMs: 30000 });

  const waiting = counts.pending + counts.toConfirm + counts.service + (counts.discounts ?? 0);

  // Jab tak kuch baaki hai — har 5 sec ghanti
  useEffect(() => {
    if (!waiting || !soundOn) return;
    ring();
    const t = setInterval(ring, RING_EVERY_MS);
    return () => clearInterval(t);
  }, [waiting, soundOn]);

  // Bada popup — jab tak koi Accept na kare
  useEffect(() => {
    if (first.current && !waiting) {
      first.current = false;
      return;
    }
    first.current = false;
    if (!waiting) {
      toast.dismiss("hotel-alarm");
      return;
    }
    const parts = [
      counts.service ? `${counts.service} room service` : "",
      counts.pending ? `${counts.pending} booking request${counts.pending === 1 ? "" : "s"}` : "",
      counts.toConfirm ? `${counts.toConfirm} advance to check` : "",
      counts.discounts ? `${counts.discounts} discount to approve` : "",
    ].filter(Boolean);
    const go = counts.service
      ? "/dashboard/room-service"
      : counts.pending || counts.toConfirm
        ? "/dashboard/bookings?tab=requests"
        : "/dashboard/approvals";
    toast.warning(`Waiting: ${parts.join(" · ")}`, {
      id: "hotel-alarm",
      duration: Infinity,
      action: { label: "Open", onClick: () => router.push(go) },
    });
  }, [waiting, counts.service, counts.pending, counts.toConfirm, counts.discounts, router]);

  if (soundOn && !needTap) return null;
  return (
    <button
      onClick={enableSound}
      className="fixed bottom-4 right-4 z-40 flex items-center gap-2 rounded-full bg-[#0F2E57] text-white px-4 h-12 shadow-lg font-semibold animate-pulse"
    >
      <BellRing className="w-5 h-5" aria-hidden="true" /> {soundOn ? "Tap to allow alert sound" : "Turn on sound alerts"}
    </button>
  );
}
