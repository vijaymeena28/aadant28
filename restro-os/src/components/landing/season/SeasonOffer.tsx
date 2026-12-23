"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Mountains_of_Christmas } from "next/font/google";
import type { SeasonOffer as Offer } from "@/lib/plan-pricing";
import s from "./season.module.css";

// Christmas + New Year offer — home page pe header ke neeche poora hissa (ped, tohfe, Santa, patakhe, barf).
// Price / % / aakhri tareekh sab lib/plan-pricing.ts (SEASON_OFFER) se aate hain. Offer khatam hote hi khud hat jaata hai.

const festive = Mountains_of_Christmas({ subsets: ["latin"], weight: "700" });
const display = "font-[family-name:var(--font-display)]";
const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;
const f = (n: number) => n.toFixed(2);

// Mohar ke daante
const SEAL = (() => {
  const n = 22;
  let d = "";
  for (let i = 0; i < n * 2; i++) {
    const a = (Math.PI * i) / n;
    const k = i % 2 ? 86 : 98;
    d += `${i ? "L" : "M"}${f(100 + k * Math.cos(a))} ${f(100 + k * Math.sin(a))}`;
  }
  return `${d}Z`;
})();

const BULB_COLORS = ["#FFC94D", "#E5383B", "#34D399", "#7DB8F5"];
const BULBS = Array.from({ length: 36 }, (_, i) => {
  const x = 20 + i * 40;
  return { x, y: f(15 + Math.sin(((x % 240) / 240) * Math.PI) * 13), color: BULB_COLORS[i % 4], delay: (i % 3) * 0.6 };
});

// Ped — neeche se upar 4 tahniyan, har ek pe barf, chalti lights aur goliyan
const ORN_COLORS = ["#FF4D4F", "#FFD84D", "#5B9DF5", "#FF8FD0", "#FFFFFF"];
const TREE = (() => {
  let k = 0;
  return [[280, 462, 158], [200, 362, 126], [124, 262, 94], [52, 166, 62]].map(([top, bot, w]) => {
    const L = 170 - w;
    const R = 170 + w;
    const gy = top + (bot - top) * 0.62;
    const gw = w * 0.6;
    const n = Math.max(2, Math.round(w / 34));
    return {
      shape: `M170 ${top} L${R} ${bot} Q170 ${bot + 34} ${L} ${bot} Z`,
      snow: `M${L + 4} ${bot - 2} Q170 ${bot + 30} ${R - 4} ${bot - 2}`,
      garland: `M${f(170 - gw)} ${f(gy - 10)} Q170 ${f(gy + 30)} ${f(170 + gw)} ${f(gy - 16)}`,
      orns: Array.from({ length: n }, (_, i) => {
        const fx = (i + 0.5) / n;
        const idx = k++;
        return { x: f(170 - w * 0.72 + fx * w * 1.44), y: f(bot - 16 + Math.sin(fx * Math.PI) * 18), color: ORN_COLORS[idx % 5], delay: (idx % 3) * 0.65 };
      }),
    };
  });
})();

const FW_COLORS = ["#FFC94D", "#FF5A5F", "#5BE39A", "#7DB8F5", "#FF8FD0", "#FFFFFF", "#C59BFF"];

function left(endsAt: number) {
  const t = Math.max(0, Math.floor((endsAt - Date.now()) / 1000));
  return { d: Math.floor(t / 86400), h: Math.floor((t % 86400) / 3600), m: Math.floor((t % 3600) / 60), s: t % 60, over: t <= 0 };
}

function Clock({ time, className = "" }: { time: ReturnType<typeof left> | null; className?: string }) {
  const z = (n?: number) => (n == null ? "--" : String(n).padStart(2, "0"));
  return (
    <div className={`${s.count} ${className}`}>
      <p>Offer ends in</p>
      <div className={`${s.clock} ${display}`}>
        <div><b>{z(time?.d)}</b><span>Days</span></div>
        <div><b>{z(time?.h)}</b><span>Hrs</span></div>
        <div><b>{z(time?.m)}</b><span>Min</span></div>
        <div><b>{z(time?.s)}</b><span>Sec</span></div>
      </div>
    </div>
  );
}

function Reindeer({ x, className }: { x: number; className: string }) {
  return (
    <g transform={`translate(${x} 8)`}>
      <g className={className}>
        <path d="M16 36 L10 50 M21 37 L19 51 M34 37 L39 50 M39 34 L46 46" stroke="#A8713F" strokeWidth="2.8" strokeLinecap="round" fill="none" />
        <ellipse cx="27" cy="30" rx="15" ry="8.5" fill="#C68B59" />
        <path d="M13 31 L5 17 L12 14 L21 25 Z" fill="#C68B59" />
        <ellipse cx="7" cy="15" rx="6.5" ry="4.8" fill="#D39A68" />
        <circle cx="1.4" cy="15.6" r="2.3" fill="#E5383B" />
        <circle cx="7.5" cy="13.6" r="1" fill="#2B1A0E" />
        <path d="M9 11 L7 2 M8 6 L3 3 M12 11 L16 2 M14 6 L19 4" stroke="#8B5E3C" strokeWidth="1.7" strokeLinecap="round" fill="none" />
        <circle cx="42" cy="26" r="2.8" fill="#F3E3D0" />
      </g>
    </g>
  );
}

export function SeasonOffer({ offer }: { offer: Offer }) {
  const endsAt = new Date(offer.endsAt).getTime();
  const [time, setTime] = useState<ReturnType<typeof left> | null>(null);
  const section = useRef<HTMLElement>(null);
  const fwRef = useRef<HTMLCanvasElement>(null);
  const snowRef = useRef<HTMLCanvasElement>(null);
  const priceRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const tick = () => setTime(left(endsAt));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [endsAt]);

  // Patakhe + barf (canvas) aur price ka ghoomna. Screen se bahar ho ya tab chhupa ho toh ruk jaata hai.
  useEffect(() => {
    const host = section.current;
    const fw = fwRef.current;
    const snow = snowRef.current;
    const price = priceRef.current;
    if (!host || !fw || !snow || !price) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const a = fw.getContext("2d");
    const b = snow.getContext("2d");
    if (!a || !b) return;

    type Spark = { x: number; y: number; vx: number; vy: number; life: number; d: number; col: string };
    type Rocket = { x: number; y: number; vy: number; ty: number };
    let W = 0;
    let H = 0;
    let flakes: { x: number; y: number; r: number; v: number; w: number }[] = [];
    let rockets: Rocket[] = [];
    let sparks: Spark[] = [];
    const pick = () => FW_COLORS[Math.floor(Math.random() * FW_COLORS.length)];

    const size = () => {
      const r = host.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      W = r.width;
      H = r.height;
      for (const [c, x] of [[fw, a], [snow, b]] as const) {
        c.width = W * dpr;
        c.height = H * dpr;
        x.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
      flakes = Array.from({ length: Math.min(180, Math.round(W / 8)) }, () => ({
        x: Math.random() * W, y: Math.random() * H, r: 0.8 + Math.random() * 2.8, v: 0.35 + Math.random() * 1.1, w: Math.random() * 6.28,
      }));
    };
    const explode = (x: number, y: number, big: boolean) => {
      const c1 = pick();
      const c2 = pick();
      const n = big ? 150 : 100;
      for (let i = 0; i < n; i++) {
        const ang = Math.random() * 6.283;
        const sp = (big ? 6.4 : 4.8) * Math.pow(Math.random(), 0.45);
        sparks.push({ x, y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, life: 1, d: 0.008 + Math.random() * 0.008, col: i % 3 ? c1 : c2 });
      }
    };
    size();
    const ro = new ResizeObserver(size);
    ro.observe(host);
    explode(W * 0.2, H * 0.22, true);
    explode(W * 0.8, H * 0.5, false);

    // Price: poore daam se ghoom ke offer pe rukta hai, phir dono taraf patakhe
    const t0 = performance.now() + 900;
    let rolled = false;
    const roll = (t: number) => {
      const p = Math.min(1, Math.max(0, (t - t0) / 1500));
      price.textContent = inr(Math.round(offer.listPrice + (offer.price - offer.listPrice) * (1 - Math.pow(1 - p, 4))));
      if (p >= 1 && !rolled) {
        rolled = true;
        const el = price.getBoundingClientRect();
        const o = fw.getBoundingClientRect();
        explode(el.left - o.left + el.width * 0.12, el.top - o.top + 20, true);
        explode(el.left - o.left + el.width * 0.88, el.top - o.top + 20, true);
      }
    };

    let raf = 0;
    let visible = true;
    let last = 0;
    const loop = (t: number) => {
      if (!rolled) roll(t);
      a.globalCompositeOperation = "destination-out";
      a.fillStyle = "rgba(0,0,0,.09)";
      a.fillRect(0, 0, W, H);
      a.globalCompositeOperation = "lighter";
      if (t - last > 480) {
        rockets.push({ x: W * (0.04 + Math.random() * 0.92), y: H - 60, vy: -(7 + Math.random() * 3), ty: H * (0.1 + Math.random() * 0.36) });
        last = t;
      }
      rockets = rockets.filter((r) => {
        r.y += r.vy;
        r.vy *= 0.985;
        a.globalAlpha = 0.9;
        a.fillStyle = "#FFE7A6";
        a.beginPath();
        a.arc(r.x + (Math.random() - 0.5) * 2, r.y, 2.2, 0, 6.283);
        a.fill();
        if (r.y <= r.ty || r.vy > -1.2) {
          explode(r.x, r.y, Math.random() > 0.5);
          return false;
        }
        return true;
      });
      sparks = sparks.filter((p) => p.life > 0);
      for (const p of sparks) {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.034;
        p.vx *= 0.982;
        p.vy *= 0.982;
        p.life -= p.d;
        a.globalAlpha = Math.max(0, p.life) * (p.life < 0.45 ? 0.4 + Math.random() * 0.6 : 1);
        a.fillStyle = p.col;
        a.beginPath();
        a.arc(p.x, p.y, 2.7, 0, 6.283);
        a.fill();
      }
      a.globalAlpha = 1;
      b.clearRect(0, 0, W, H);
      b.fillStyle = "#fff";
      for (const fl of flakes) {
        fl.y += fl.v;
        fl.w += 0.012;
        fl.x += Math.sin(fl.w) * 0.45;
        if (fl.y > H + 4) {
          fl.y = -4;
          fl.x = Math.random() * W;
        }
        b.globalAlpha = 0.25 + fl.r / 5;
        b.beginPath();
        b.arc(fl.x, fl.y, fl.r, 0, 6.283);
        b.fill();
      }
      b.globalAlpha = 1;
      raf = visible && !document.hidden ? requestAnimationFrame(loop) : 0;
    };
    const start = () => {
      if (!raf && visible && !document.hidden) raf = requestAnimationFrame(loop);
    };
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      start();
    });
    io.observe(host);
    document.addEventListener("visibilitychange", start);
    start();

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      document.removeEventListener("visibilitychange", start);
      price.textContent = inr(offer.price);
    };
  }, [offer.listPrice, offer.price]);

  if (time?.over) return null;

  return (
    <section ref={section} className={s.offer} aria-label="Christmas and New Year offer">
      <div className={s.stars} />
      <canvas ref={fwRef} className={`${s.canvas} ${s.fw}`} aria-hidden="true" />
      <div className={s.moon} />

      {/* Santa ki gaadi — apni drawing, har phone pe ek jaisi */}
      <svg className={s.sleigh} viewBox="0 0 262 70" aria-hidden="true">
        <path d="M14 36 H170" stroke="#FFD84D" strokeWidth="1.3" fill="none" />
        <Reindeer x={0} className={s.deer} />
        <Reindeer x={52} className={`${s.deer} ${s.deer2}`} />
        <Reindeer x={104} className={`${s.deer} ${s.deer3}`} />
        <circle cx="236" cy="24" r="13" fill="#8B5E3C" />
        <path d="M228 14 Q236 6 244 14" stroke="#6B4423" strokeWidth="2.4" fill="none" strokeLinecap="round" />
        <circle cx="206" cy="26" r="11" fill="#D62828" />
        <circle cx="203" cy="12" r="6.5" fill="#FFD9B8" />
        <ellipse cx="200.5" cy="16.5" rx="6.5" ry="5" fill="#fff" />
        <path d="M196.5 9 Q203 -3 213 3 L209.5 9 Z" fill="#D62828" />
        <rect x="195.5" y="7.2" width="15" height="3.6" rx="1.8" fill="#fff" />
        <circle cx="213.5" cy="3" r="2.6" fill="#fff" />
        <path d="M168 32 Q166 52 184 54 H238 Q252 54 254 38 V24 Q244 34 228 34 H180 Q172 34 168 32 Z" fill="#E5383B" />
        <path d="M172 40 Q178 46 190 46 H240" stroke="#FFD84D" strokeWidth="2" fill="none" strokeLinecap="round" />
        <path d="M184 54 V63 M236 54 V63 M160 56 Q158 64 168 64 H246 Q258 64 258 55" stroke="#FFD84D" strokeWidth="2.6" fill="none" strokeLinecap="round" />
      </svg>

      <div className={s.lights} aria-hidden="true">
        <svg viewBox="0 0 1440 46" preserveAspectRatio="none">
          <path d="M0 4 Q 120 34 240 8 T 480 8 T 720 8 T 960 8 T 1200 8 T 1440 8" fill="none" stroke="rgba(255,255,255,.35)" strokeWidth="1.5" />
          {BULBS.map((b) => (
            <ellipse key={b.x} className={s.bulb} cx={b.x} cy={b.y} rx="5" ry="7" fill={b.color} style={{ color: b.color, animationDelay: `${b.delay}s` }} />
          ))}
        </svg>
      </div>

      <div className={s.side}>
        <div className={s.seal}>
          <svg className={s.rays} viewBox="0 0 200 200" aria-hidden="true">
            <defs>
              <radialGradient id="season-seal" cx="40%" cy="32%">
                <stop offset="0" stopColor="#FFF3C4" /><stop offset=".55" stopColor="#FFC94D" /><stop offset="1" stopColor="#FF9F1C" />
              </radialGradient>
            </defs>
            <path d={SEAL} fill="url(#season-seal)" />
            <circle cx="100" cy="100" r="76" fill="none" stroke="rgba(120,70,0,.35)" strokeWidth="1.2" strokeDasharray="3 5" />
          </svg>
          <div className={`${s.sealIn} ${display}`}>
            <div className={s.pct}>{offer.percent}<sup>%</sup></div>
            <div className={s.off}>OFF</div>
            <div className={s.tag}>Yearly plan</div>
          </div>
          <div className={`${s.ribbon} ${display}`}>ALL 4 APPS · {inr(offer.price)} EACH</div>
        </div>
        <Clock time={time} />
      </div>

      <div className={s.content}>
        <span className={s.pill}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l4 6h-2.5l3.5 5h-3l4 6H6l4-6H7l3.5-5H8l4-6z" fill="#34D399" /><rect x="10.7" y="19" width="2.6" height="3" rx=".6" fill="#B45309" /><circle cx="12" cy="2.6" r="1.6" fill="#FFC94D" /></svg>
          Christmas + New Year Offer · 25 Dec – 2 Jan
        </span>
        <h2 className={`${s.title} ${festive.className}`}>Merry Christmas &amp;<em>Happy New Year 2027</em></h2>
        <p className={s.sub}>One full year of AADANT28 for just</p>
        <div className={s.priceRow}>
          <span className={`${s.was} ${display}`}><span className="sr-only">Full price </span>{inr(offer.listPrice)}</span>
          <span className={s.nowBox}>
            <svg className={s.hat} viewBox="0 0 124 96" aria-hidden="true">
              <defs>
                <linearGradient id="season-hat" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#FF5A5F" /><stop offset="1" stopColor="#C1121F" /></linearGradient>
              </defs>
              <path d="M16 74 C 18 42 40 12 70 10 C 94 9 110 28 108 56 L 98 58 C 97 44 90 37 81 38 C 91 50 97 62 97 76 Z" fill="url(#season-hat)" />
              <path d="M40 30 C 50 20 62 16 74 17" stroke="rgba(255,255,255,.35)" strokeWidth="4" fill="none" strokeLinecap="round" />
              <rect x="6" y="66" width="100" height="24" rx="12" fill="#fff" />
              <rect x="6" y="78" width="100" height="12" rx="6" fill="#E6EEF8" opacity=".7" />
              <circle cx="106" cy="62" r="13" fill="#fff" />
            </svg>
            <span ref={priceRef} className={`${s.now} ${display}`}>{inr(offer.price)}</span>
          </span>
          <span className={s.per}>/ year</span>
        </div>
        <p className={s.save}>You save <b>{inr(offer.save)}</b> · only {inr(offer.perMonth)} a month · every feature included</p>
        <div className={s.apps}><span>Restaurant</span><span>Hotel</span><span>Snooker / Billiard</span><span>Gym</span></div>
        <Clock time={time} className={s.mcount} />
        <div className={s.cta}>
          <Link href="/register" className={`${s.btn} ${display}`}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="10" width="18" height="11" rx="2" fill="#E5383B" /><rect x="2" y="7" width="20" height="5" rx="1.5" fill="#F25C5F" /><rect x="10.5" y="7" width="3" height="14" fill="#fff" /><path d="M12 7C8 1 4 5 12 7c8-2 4-6 0 0" fill="#C1121F" /></svg>
            Get the offer →
          </Link>
          <small>Try free for 7 days first. No card needed.</small>
        </div>
      </div>

      <div className={s.scenery} aria-hidden="true">
        <svg className={s.tree} viewBox="0 0 340 520">
          <defs>
            <linearGradient id="season-tree" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#34D399" /><stop offset=".5" stopColor="#0E9F6E" /><stop offset="1" stopColor="#065F46" /></linearGradient>
            <radialGradient id="season-orn" cx="35%" cy="30%"><stop offset="0" stopColor="#fff" stopOpacity=".9" /><stop offset=".35" stopColor="#fff" stopOpacity="0" /></radialGradient>
          </defs>
          <rect x="152" y="440" width="36" height="52" rx="5" fill="#7C4A21" />
          {TREE.map((t) => (
            <g key={t.shape}>
              <path d={t.shape} fill="#053D2E" transform="translate(0 7)" />
              <path d={t.shape} fill="url(#season-tree)" />
              <path d={t.snow} fill="none" stroke="#fff" strokeWidth="11" strokeLinecap="round" strokeDasharray="26 9 14 7 34 8" opacity=".95" />
            </g>
          ))}
          {TREE.map((t) => (
            <path key={t.garland} className={s.garland} d={t.garland} fill="none" stroke="#FFE27A" strokeWidth="6" strokeLinecap="round" />
          ))}
          {TREE.flatMap((t) => t.orns).map((o) => (
            <g key={`${o.x}-${o.y}`} className={s.orn} style={{ color: o.color, animationDelay: `${o.delay}s` }}>
              <circle cx={o.x} cy={o.y} r="10" fill={o.color} />
              <circle cx={o.x} cy={o.y} r="10" fill="url(#season-orn)" />
            </g>
          ))}
          <path className={s.star} d="M170 12 l8.5 18.5 20 2.4 -14.8 13.8 4 19.8 -17.7 -9.9 -17.7 9.9 4 -19.8 -14.8 -13.8 20 -2.4z" fill="#FFD84D" stroke="#FFF3B0" strokeWidth="2" />
        </svg>
        <svg className={s.gifts} viewBox="0 0 250 190">
          <g className={s.gift}><rect x="8" y="78" width="104" height="96" rx="8" fill="#E5383B" /><rect x="50" y="78" width="20" height="96" fill="#FFD84D" /><rect x="2" y="66" width="116" height="24" rx="7" fill="#F25C5F" /><rect x="50" y="66" width="20" height="24" fill="#FFE27A" /><path d="M60 66 C 30 30 14 58 60 66 C 90 30 106 58 60 66" fill="#FFD84D" /></g>
          <g className={`${s.gift} ${s.g2}`}><rect x="124" y="104" width="78" height="70" rx="7" fill="#2F80ED" /><rect x="156" y="104" width="14" height="70" fill="#fff" /><rect x="118" y="94" width="90" height="20" rx="6" fill="#5B9DF5" /><rect x="156" y="94" width="14" height="20" fill="#fff" /><path d="M163 94 C 142 68 130 90 163 94 C 184 68 196 90 163 94" fill="#fff" /></g>
          <g className={`${s.gift} ${s.g3}`}><rect x="186" y="128" width="56" height="46" rx="6" fill="#10B981" /><rect x="208" y="128" width="12" height="46" fill="#E5383B" /><rect x="182" y="120" width="64" height="16" rx="5" fill="#34D399" /><rect x="208" y="120" width="12" height="16" fill="#F25C5F" /><path d="M214 120 C 198 100 190 116 214 120 C 230 100 238 116 214 120" fill="#E5383B" /></g>
        </svg>
      </div>

      <div className={s.ground} aria-hidden="true"><svg viewBox="0 0 1440 110" preserveAspectRatio="none"><path d="M0 110V50c160-40 320-44 500-22s330 40 520 12 300-34 420-14v84z" fill="#CFE3F8" /></svg></div>
      <div className={`${s.ground} ${s.front}`} aria-hidden="true"><svg viewBox="0 0 1440 60" preserveAspectRatio="none"><path d="M0 60V30c120-22 260-26 400-12s280 26 420 8 260-28 380-18 180 16 240 8v44z" fill="#fff" /></svg></div>
      <canvas ref={snowRef} className={`${s.canvas} ${s.snow}`} aria-hidden="true" />
    </section>
  );
}
