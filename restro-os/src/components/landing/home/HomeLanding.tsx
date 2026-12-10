"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowRight, Check, Play, X } from "lucide-react";
import { BusinessBand, TAB_KEYS, useBusinessTab, type BusinessTab } from "@/components/landing/BusinessTabs";
import { TutorialPlayer } from "@/components/tutorial-player";
import { youTubeLink, type TutorialMap } from "@/lib/tutorial-videos";
import { BUSINESSES, COMMON, DETAILS, TONE, type Detail } from "./content";
import { MockView } from "./Mocks";
import s from "./home3d.module.css";

// Home page — "Choose your business" band (pehle jaisa) + 3D stage + har business ke features. Har cheez click pe popup.

type Popup = { kind: "detail"; d: Detail; biz: BusinessTab; showOnTop?: boolean } | { kind: "tour"; biz: BusinessTab } | null;

const eyebrow = "text-[13px] font-semibold tracking-[0.14em] uppercase text-[#1558B0]";
const h2 = "font-[family-name:var(--font-display)] font-extrabold text-3xl sm:text-[44px] tracking-[-0.03em] leading-[1.08]";
const CARD_POS = [
  { left: "-1em", top: "2.5em" },
  { left: "21em", top: "2.5em" },
  { left: "6em", top: "25.5em" },
];

export function HomeLanding({ videos }: { videos: TutorialMap }) {
  const { tab, choose } = useBusinessTab();
  const biz: BusinessTab = tab ?? "restaurant";
  const b = BUSINESSES[biz];
  const [popup, setPopup] = useState<Popup>(null);
  const heroRef = useRef<HTMLElement>(null);

  // 3D stage — mouse ka jhukav seedha element pe (har move pe poora page dobara nahi banta); business badle toh 360° ghoomta hai
  const sceneRef = useRef<HTMLDivElement>(null);
  const tilt = useRef({ x: 0, y: 0 });
  const spin = useRef(0);
  const lastBiz = useRef(biz);
  const raf = useRef(0);
  const apply = useCallback(() => {
    const el = sceneRef.current;
    if (!el) return;
    el.style.transform = `rotateX(${(12 - tilt.current.y * 24).toFixed(2)}deg) rotateY(${(-20 + tilt.current.x * 40 + spin.current).toFixed(2)}deg)`;
  }, []);
  useEffect(() => {
    if (lastBiz.current !== biz) {
      spin.current += 360;
      lastBiz.current = biz;
    }
    apply();
  }, [biz, apply]);
  useEffect(() => () => cancelAnimationFrame(raf.current), []);
  const onMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    tilt.current = { x: (e.clientX - r.left) / r.width - 0.5, y: (e.clientY - r.top) / r.height - 0.5 };
    if (raf.current) return;
    raf.current = requestAnimationFrame(() => {
      raf.current = 0;
      apply();
    });
  };
  const onLeave = () => {
    tilt.current = { x: 0, y: 0 };
    apply();
  };

  // Screen se door wale section ki animation roko (data-anim-off, CSS home3d.module.css mein) — paas aate hi chalu
  useEffect(() => {
    const parent = heroRef.current?.parentElement;
    if (!parent || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) e.target.removeAttribute("data-anim-off");
          else e.target.setAttribute("data-anim-off", "");
        }
      },
      { rootMargin: "200px 0px" }
    );
    parent.querySelectorAll(":scope > section").forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);

  // Popup — Esc se band, peeche ka page na hile
  useEffect(() => {
    if (!popup) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setPopup(null);
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [popup]);

  const detail = (d: Detail, k: BusinessTab = biz, showOnTop = false) => setPopup({ kind: "detail", d, biz: k, showOnTop });
  const bizDetail = (k: BusinessTab): Detail => ({
    icon: BUSINESSES[k].icon,
    title: `${BUSINESSES[k].label} app`,
    text: BUSINESSES[k].sub,
    points: BUSINESSES[k].highlights.map((h) => h.title),
  });
  const showOnTop = (k: BusinessTab) => {
    setPopup(null);
    choose(k);
    heroRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <>
      <BusinessBand tab={tab} onChoose={choose} />

      {/* HERO — 3D stage */}
      <section
        ref={heroRef}
        className="overflow-hidden scroll-mt-20 bg-[#0B2545] bg-[linear-gradient(rgba(255,255,255,.045)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,.045)_1px,transparent_1px)] bg-[length:48px_48px]"
      >
        <div className="mx-auto max-w-6xl px-4 sm:px-6 pt-16 pb-14 sm:pt-20 sm:pb-16 flex flex-wrap items-center gap-10">
          <div className="flex-[1_1_420px] min-w-0">
            <p className="text-[13px] font-semibold tracking-[0.14em] uppercase text-[#7DB8F5] mb-4">{b.label} software · AADANT28</p>
            <h1 className="font-[family-name:var(--font-display)] font-extrabold text-[38px] sm:text-[52px] lg:text-[60px] leading-[1.03] tracking-[-0.035em] text-white">
              Run your whole business from one screen.
            </h1>
            <p className="mt-5 text-lg leading-relaxed text-[#B9CBE4] max-w-[520px]">{b.sub}</p>
            <div className="mt-7 flex flex-wrap gap-3">
              <a href={b.register} className="inline-flex items-center gap-2 h-[52px] px-6 rounded-xl bg-[#1E6FD9] hover:bg-[#1558B0] text-white font-semibold transition">
                Start free trial <ArrowRight className="w-[18px] h-[18px]" aria-hidden="true" />
              </a>
              <button type="button" onClick={() => setPopup({ kind: "tour", biz })} className="inline-flex items-center gap-2.5 h-[52px] px-5 rounded-xl border border-white/30 text-white font-semibold hover:bg-white/10 transition">
                <span className="w-[26px] h-[26px] rounded-full bg-white inline-flex items-center justify-center">
                  <Play className="w-3 h-3 fill-[#0B2545] text-[#0B2545] translate-x-[1px]" aria-hidden="true" />
                </span>
                Watch the {b.tour} tour
              </button>
            </div>
            <p className="mt-5 text-sm text-[#8FA6C4]">No card needed · Works on any phone · Hindi &amp; English · Help on WhatsApp</p>
          </div>

          <div className="flex-[1_1_540px] min-w-0 py-2" onMouseMove={onMove} onMouseLeave={onLeave} style={{ containerType: "inline-size", perspective: "1100px" }}>
            <div
              ref={sceneRef}
              className={`relative mx-auto ${s.stage}`}
              style={{ fontSize: "2.25cqw", width: "40em", height: "31em", transformStyle: "preserve-3d", transform: "rotateX(12deg) rotateY(-20deg)" }}
            >
              <div className={`absolute inset-0 ${s.sway}`} style={{ transformStyle: "preserve-3d" }}>
                {/* Ghoomti ring + roshni */}
                <div aria-hidden="true" className="absolute rounded-full bg-[rgba(30,111,217,0.22)]" style={{ left: "3em", top: "6em", width: "34em", height: "34em", filter: "blur(2.4em)", transform: "rotateX(76deg) translateZ(-6em)" }} />
                <div aria-hidden="true" className={`absolute rounded-full ${s.orbit}`} style={{ left: "4em", top: "7em", width: "32em", height: "32em", border: ".14em dashed rgba(125,184,245,.55)", transformStyle: "preserve-3d" }}>
                  <span className="absolute rounded-full bg-[#7DB8F5]" style={{ left: "50%", top: "-.5em", width: "1em", height: "1em", boxShadow: "0 0 1.2em #7DB8F5" }} />
                  <span className="absolute rounded-full bg-white" style={{ left: "6%", top: "70%", width: ".7em", height: ".7em", boxShadow: "0 0 1em #fff" }} />
                  <span className="absolute rounded-full bg-[#16A34A]" style={{ right: "4%", top: "28%", width: ".8em", height: ".8em", boxShadow: "0 0 1em #16A34A" }} />
                </div>

                {/* Tablet (motai ke saath) */}
                <div className="absolute" style={{ left: "3.5em", top: "4.5em", width: "28em", height: "19.5em", transformStyle: "preserve-3d", transform: "translateZ(2em)" }}>
                  <div aria-hidden="true" className="absolute inset-0 bg-[#050C17]" style={{ borderRadius: "1.4em", transform: "translateZ(-1.3em)" }} />
                  <div aria-hidden="true" className="absolute inset-0 bg-[#0A1626]" style={{ borderRadius: "1.4em", transform: "translateZ(-.65em)" }} />
                  <div className="absolute inset-0 bg-[#0E1E33]" style={{ borderRadius: "1.4em", padding: ".7em", boxShadow: "0 2.4em 4em -1em rgba(0,0,0,.65), inset 0 0 0 .08em rgba(255,255,255,.12)" }}>
                    <div className="w-full h-full bg-[#F6FAFF] overflow-hidden flex flex-col" style={{ borderRadius: ".9em" }}>
                      <div className="flex items-center justify-between bg-white border-b border-[#E3EDF7]" style={{ padding: ".9em 1.1em" }}>
                        <span className="font-bold text-[#0B2545]" style={{ fontSize: "1em" }}>{b.stage.screen}</span>
                        <span className="inline-flex items-center font-semibold text-[#0E7A4F]" style={{ gap: ".4em", fontSize: ".72em" }}>
                          <span className={`rounded-full bg-[#16A34A] ${s.live}`} style={{ width: ".55em", height: ".55em" }} />
                          Live
                        </span>
                      </div>
                      <div className="flex" style={{ gap: ".7em", padding: ".8em 1.1em" }}>
                        {b.stage.stats.map((st) => (
                          <div key={st.k} className="flex-1 bg-white border border-[#E3EDF7]" style={{ borderRadius: ".6em", padding: ".55em .7em" }}>
                            <div className="text-[#5B6B82]" style={{ fontSize: ".62em" }}>{st.k}</div>
                            <div className="font-bold text-[#0B2545]" style={{ fontSize: "1.05em" }}>{st.v}</div>
                          </div>
                        ))}
                      </div>
                      <div className="flex flex-col" style={{ gap: ".45em", padding: "0 1.1em" }}>
                        {b.stage.rows.map((r) => (
                          <div key={r.a} className="flex items-center justify-between bg-white border border-[#E3EDF7]" style={{ gap: ".6em", borderRadius: ".55em", padding: ".5em .7em" }}>
                            <span className="font-bold text-[#0B2545]" style={{ fontSize: ".74em", minWidth: "4.4em" }}>{r.a}</span>
                            <span className="flex-1 text-[#5B6B82]" style={{ fontSize: ".7em" }}>{r.b}</span>
                            <span className={`font-bold rounded-full ${TONE[r.tone]}`} style={{ fontSize: ".64em", padding: ".2em .6em" }}>{r.c}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Phone */}
                <div className={`absolute ${s.fp}`} style={{ left: "28em", top: "7em", width: "10.5em", height: "20.5em", transformStyle: "preserve-3d" }}>
                  <div aria-hidden="true" className="absolute inset-0 bg-[#050C17]" style={{ borderRadius: "1.6em", transform: "translateZ(-.9em)" }} />
                  <div className="absolute inset-0 bg-[#0E1E33]" style={{ borderRadius: "1.6em", padding: ".5em", boxShadow: "0 2em 3em -1em rgba(0,0,0,.7), inset 0 0 0 .08em rgba(255,255,255,.14)" }}>
                    <div className="w-full h-full bg-white overflow-hidden flex flex-col" style={{ borderRadius: "1.2em" }}>
                      <div className="bg-[#1E6FD9] text-white" style={{ padding: "1.1em .8em .7em" }}>
                        <div style={{ fontSize: ".6em", opacity: 0.9 }}>{b.stage.phoneKicker}</div>
                        <div className="font-bold" style={{ fontSize: ".85em" }}>{b.stage.phoneTitle}</div>
                      </div>
                      <div className="flex-1 flex flex-col" style={{ gap: ".4em", padding: ".6em" }}>
                        {b.stage.phoneItems.map((p) => (
                          <div key={p.a} className="flex justify-between border border-[#E3EDF7]" style={{ gap: ".4em", borderRadius: ".5em", padding: ".45em .5em" }}>
                            <span className="font-semibold text-[#0B2545]" style={{ fontSize: ".62em" }}>{p.a}</span>
                            <span className="text-[#5B6B82]" style={{ fontSize: ".62em" }}>{p.b}</span>
                          </div>
                        ))}
                      </div>
                      <div className="bg-[#0B2545] text-white text-center font-bold" style={{ margin: ".6em", borderRadius: ".6em", padding: ".55em", fontSize: ".66em" }}>{b.stage.phoneCta}</div>
                    </div>
                  </div>
                </div>

                {/* Tairte cards — tap = jaankari */}
                {b.stage.cards.map((c, i) => {
                  const Icon = c.icon;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => detail(DETAILS[c.id])}
                      aria-label={`${c.t} — see how it works`}
                      className={`absolute text-left flex items-center bg-white/95 border border-white/20 ${s.fcard} ${[s.fa, s.fc, s.fb][i]}`}
                      style={{ ...CARD_POS[i], width: "14em", gap: ".7em", borderRadius: "1em", padding: ".8em .9em", boxShadow: "0 1.6em 2.8em -1em rgba(0,0,0,.6)" }}
                    >
                      <span className="flex-none inline-flex items-center justify-center bg-[#E8F3FE] text-[#1E6FD9]" style={{ width: "2.3em", height: "2.3em", borderRadius: ".7em" }}>
                        <Icon style={{ width: "1.2em", height: "1.2em" }} aria-hidden="true" />
                      </span>
                      <span className="min-w-0">
                        <span className="block font-bold text-[#0B2545]" style={{ fontSize: ".82em" }}>{c.t}</span>
                        <span className="block text-[#5B6B82]" style={{ fontSize: ".66em" }}>{c.s}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
            <p className="mt-1 text-center text-[13px] text-[#8FA6C4]">Move your mouse over it · tap a card to open it</p>
          </div>
        </div>
      </section>

      {/* INSIDE THE APP — 4 khaas features, har ek ka chalta namuna */}
      <section id="inside" className="overflow-x-clip bg-white px-4 sm:px-6 pt-20 pb-10 scroll-mt-20">
        <div className="mx-auto max-w-6xl">
          <div className={`flex flex-wrap items-end justify-between gap-5 ${s.reveal}`}>
            <div className="max-w-2xl">
              <p className={eyebrow}>Inside the {b.label.toLowerCase()} app</p>
              <h2 className={`mt-2.5 ${h2}`}>{b.inside}</h2>
            </div>
            <div role="group" aria-label="Switch business" className="flex flex-wrap gap-2">
              {TAB_KEYS.map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => choose(k)}
                  aria-pressed={biz === k}
                  className={`h-11 px-4 rounded-full font-semibold text-[15px] border transition ${biz === k ? "bg-[#0B2545] text-white border-[#0B2545]" : "bg-white text-[#0B2545] border-[#DCE9F7] hover:border-[#1E6FD9]"}`}
                >
                  {BUSINESSES[k].label}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-14 flex flex-col gap-16 sm:gap-[72px]">
            {b.highlights.map((h, i) => (
              <div key={`${biz}-${h.kicker}`} className={`flex flex-wrap items-center gap-10 sm:gap-12 ${i % 2 ? "flex-row-reverse" : ""} ${s.reveal}`}>
                <div className="flex-[1_1_400px] min-w-0">
                  <span className="inline-flex items-center h-[30px] px-3 rounded-full bg-[#E8F3FE] text-[#1558B0] text-[13px] font-bold">
                    0{i + 1} · {h.kicker}
                  </span>
                  <h3 className="mt-3.5 font-[family-name:var(--font-display)] font-bold text-[26px] sm:text-[34px] tracking-[-0.02em] leading-[1.12]">{h.title}</h3>
                  <p className="mt-3.5 text-[17px] leading-[1.65] text-[#5B6B82]">{h.text}</p>
                  <ul className="mt-4 flex flex-col gap-2.5">
                    {h.points.map((p) => (
                      <li key={p} className="flex gap-2.5 items-start text-base">
                        <Check className="w-5 h-5 mt-0.5 shrink-0 text-[#16A34A]" strokeWidth={2.5} aria-hidden="true" />
                        {p}
                      </li>
                    ))}
                  </ul>
                  <button
                    type="button"
                    onClick={() => detail({ icon: b.icon, title: h.title, text: h.text, points: h.points })}
                    className="mt-5 inline-flex items-center gap-2 h-11 px-4 rounded-xl border border-[#DCE9F7] bg-[#F6FAFF] text-[#1558B0] font-semibold hover:border-[#1E6FD9] transition"
                  >
                    See how it works <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
                <div className="flex-[1_1_440px] min-w-0 flex justify-center [perspective:1100px]">
                  <div
                    className={`relative w-full max-w-[480px] h-[330px] rounded-3xl overflow-hidden bg-[#0B2545] bg-[linear-gradient(rgba(255,255,255,.05)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,.05)_1px,transparent_1px)] bg-[length:32px_32px] shadow-[0_40px_70px_-36px_rgba(11,37,69,0.8),inset_0_0_0_1px_rgba(255,255,255,0.08)] ${i % 2 ? s.m3dr : s.m3d}`}
                  >
                    <MockView mock={h.mock} />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ALL FEATURES of the chosen business */}
      <section id="all-features" className="overflow-x-clip bg-white px-4 sm:px-6 pt-12 pb-20 scroll-mt-20">
        <div className="mx-auto max-w-6xl">
          <div className={s.reveal}>
            <h2 className="font-[family-name:var(--font-display)] font-extrabold text-[26px] sm:text-4xl tracking-[-0.03em]">All {b.label.toLowerCase()} features</h2>
            <p className="mt-2 text-base text-[#5B6B82]">Every plan has all of them. Tap any feature to read more.</p>
          </div>
          <div className={`mt-7 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 ${s.reveal}`}>
            {b.features.map((f, i) => {
              const Icon = f.icon;
              return (
                <button
                  key={`${biz}-${f.title}`}
                  type="button"
                  onClick={() => detail({ icon: f.icon, title: f.title, text: `${f.text} The training video shows it step by step.`, points: [] })}
                  className={`text-left bg-[#F6FAFF] border border-[#E3EDF7] rounded-2xl p-[18px] flex gap-3.5 items-start ${s.t3d}`}
                >
                  <span className={`w-[42px] h-[42px] shrink-0 rounded-xl bg-[#0B2545] text-white inline-flex items-center justify-center ${s.bob}`} style={{ animationDelay: `${(i * 0.25).toFixed(2)}s` }}>
                    <Icon className="w-5 h-5" aria-hidden="true" />
                  </span>
                  <span className="min-w-0">
                    <span className="block font-bold">{f.title}</span>
                    <span className="block mt-1 text-sm text-[#5B6B82] leading-normal">{f.text}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* FOUR APPS — palatne wale 3D cards */}
      <section id="apps" className="overflow-x-clip bg-[#F6FAFF] px-4 sm:px-6 py-20 scroll-mt-20">
        <div className="mx-auto max-w-6xl">
          <div className={s.reveal}>
            <p className={eyebrow}>Four apps · one login</p>
            <h2 className={`mt-2.5 ${h2}`}>Made for how your business works.</h2>
            <p className="mt-3 text-[17px] text-[#5B6B82] max-w-xl">Point at a card to flip it. Tap to see the details and the training video.</p>
          </div>
          <div className={`mt-9 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-[18px] ${s.reveal}`}>
            {TAB_KEYS.map((k) => {
              const B = BUSINESSES[k];
              const Icon = B.icon;
              return (
                <button key={k} type="button" onClick={() => detail(bizDetail(k), k, true)} aria-label={`${B.label} app — see details`} className={`relative h-[280px] text-left text-[#0B2545] ${s.flip}`}>
                  <span className={`absolute inset-0 block ${s.flipIn}`}>
                    <span className={`absolute inset-0 bg-white border border-[#DCE9F7] rounded-[20px] p-6 flex flex-col gap-3.5 shadow-[0_18px_36px_-28px_rgba(11,37,69,0.5)] ${s.face}`}>
                      <span className="w-14 h-14 rounded-2xl bg-[#0B2545] text-white inline-flex items-center justify-center">
                        <Icon className="w-7 h-7" aria-hidden="true" />
                      </span>
                      <span className="font-[family-name:var(--font-display)] font-bold text-[26px]">{B.label}</span>
                      <span className="text-[15px] text-[#5B6B82] leading-normal">{B.line}</span>
                      <span className="mt-auto text-[13px] font-semibold text-[#1558B0]">Point to flip ↻</span>
                    </span>
                    <span className={`absolute inset-0 bg-[#0B2545] rounded-[20px] p-6 flex flex-col gap-3 text-white [transform:rotateY(180deg)] ${s.face}`}>
                      <span className="font-[family-name:var(--font-display)] font-bold text-[22px]">{B.label} app</span>
                      {B.highlights.slice(0, 3).map((h) => (
                        <span key={h.kicker} className="flex gap-2.5 items-start text-[15px] text-[#DCE7F5]">
                          <Check className="w-[18px] h-[18px] mt-0.5 shrink-0 text-[#7DB8F5]" strokeWidth={2.5} aria-hidden="true" />
                          {h.kicker}
                        </span>
                      ))}
                      <span className="mt-auto inline-flex items-center gap-1.5 font-semibold">
                        Open details <ArrowRight className="w-4 h-4" aria-hidden="true" />
                      </span>
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* IN EVERY APP */}
      <section id="features" className="overflow-x-clip bg-white px-4 sm:px-6 py-20 scroll-mt-20">
        <div className="mx-auto max-w-6xl">
          <div className={s.reveal}>
            <p className={eyebrow}>In every app</p>
            <h2 className={`mt-2.5 ${h2}`}>Everything your counter needs.</h2>
          </div>
          <div className={`mt-9 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 ${s.reveal}`}>
            {COMMON.map((id) => {
              const d = DETAILS[id];
              const Icon = d.icon;
              return (
                <button key={id} type="button" onClick={() => detail(d)} className={`text-left bg-[#F6FAFF] border border-[#E3EDF7] rounded-[18px] p-[22px] flex gap-4 items-start ${s.t3d}`}>
                  <span className="w-11 h-11 shrink-0 rounded-xl bg-white border border-[#DCE9F7] text-[#1E6FD9] inline-flex items-center justify-center">
                    <Icon className="w-[22px] h-[22px]" aria-hidden="true" />
                  </span>
                  <span className="min-w-0">
                    <span className="block font-bold text-[17px]">{d.title}</span>
                    <span className="block mt-1 text-[15px] text-[#5B6B82] leading-normal">{d.text}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* START */}
      <section id="start" className="overflow-x-clip bg-[#F6FAFF] px-4 sm:px-6 py-20 scroll-mt-20">
        <div className={`mx-auto max-w-6xl flex flex-wrap gap-8 items-stretch ${s.reveal}`}>
          <div className="flex-[1_1_420px] min-w-0">
            <h2 className={h2}>Start today. It takes 2 minutes.</h2>
            <ol className="mt-7 flex flex-col gap-3.5">
              {[
                ["Register free", "with your mobile and email."],
                ["Add your menu, rooms, tables or plans.", "The training video shows every step."],
                ["Print your QR and start billing.", "Your staff learn it in a day."],
              ].map(([bold, rest], i) => (
                <li key={bold} className="flex gap-3.5 items-start">
                  <span className="w-8 h-8 shrink-0 rounded-full bg-[#1E6FD9] text-white font-bold inline-flex items-center justify-center">{i + 1}</span>
                  <span className="text-[17px] leading-normal">
                    <b>{bold}</b> {rest}
                  </span>
                </li>
              ))}
            </ol>
          </div>
          <div className={`flex-[1_1_380px] min-w-0 bg-[#0B2545] rounded-3xl p-9 flex flex-col justify-center gap-4 ${s.t3d}`}>
            <p className="font-[family-name:var(--font-display)] font-bold text-[28px] leading-tight text-white">Every feature in every plan. Monthly or yearly. No setup fee.</p>
            <div className="mt-2 flex flex-wrap gap-3">
              <a href={b.register} className="inline-flex items-center h-[52px] px-6 rounded-xl bg-white text-[#0B2545] font-bold hover:bg-[#E8F3FE] transition">
                Register your {b.noun}
              </a>
              <a href={b.plans} className="inline-flex items-center h-[52px] px-5 rounded-xl border border-white/30 text-white font-semibold hover:bg-white/10 transition">
                See plans
              </a>
            </div>
          </div>
        </div>
      </section>

      {popup && (
        <div className="fixed inset-0 z-[70] bg-[rgba(6,18,36,0.62)] flex items-end sm:items-center justify-center sm:p-4" onClick={() => setPopup(null)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="home-popup-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-[600px] max-h-[92vh] overflow-y-auto bg-white rounded-t-3xl sm:rounded-3xl p-6 sm:p-7 shadow-[0_40px_80px_-30px_rgba(0,0,0,0.6)]"
          >
            {popup.kind === "tour" ? (
              <TourBody biz={popup.biz} videos={videos} onClose={() => setPopup(null)} />
            ) : (
              <>
                <PopupHead icon={popup.d.icon} title={popup.d.title} onClose={() => setPopup(null)} />
                <p className="mt-4 text-base leading-relaxed text-[#5B6B82]">{popup.d.text}</p>
                {popup.d.points.length > 0 && (
                  <ul className="mt-4 flex flex-col gap-2.5">
                    {popup.d.points.map((p) => (
                      <li key={p} className="flex gap-2.5 items-start text-[15px] text-[#0B2545]">
                        <Check className="w-[18px] h-[18px] mt-0.5 shrink-0 text-[#16A34A]" strokeWidth={2.5} aria-hidden="true" />
                        {p}
                      </li>
                    ))}
                  </ul>
                )}
                <div className="mt-6 flex flex-wrap gap-2.5">
                  <a href={BUSINESSES[popup.biz].register} className="inline-flex items-center h-12 px-5 rounded-xl bg-[#1E6FD9] hover:bg-[#1558B0] text-white font-semibold transition">
                    Start free trial
                  </a>
                  <button type="button" onClick={() => setPopup({ kind: "tour", biz: popup.biz })} className="inline-flex items-center gap-2 h-12 px-4 rounded-xl border border-[#DCE9F7] text-[#0B2545] font-semibold hover:border-[#1E6FD9] transition">
                    <Play className="w-3.5 h-3.5 fill-[#FF0033] text-[#FF0033]" aria-hidden="true" /> Watch training video
                  </button>
                  {popup.showOnTop && (
                    <button type="button" onClick={() => showOnTop(popup.biz)} className="h-12 px-4 rounded-xl border border-[#DCE9F7] bg-[#F6FAFF] text-[#1558B0] font-semibold hover:border-[#1E6FD9] transition">
                      Show it in 3D above
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}

function PopupHead({ icon: Icon, title, onClose }: { icon: Detail["icon"]; title: string; onClose: () => void }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="flex gap-3.5 items-center min-w-0">
        <span className="w-12 h-12 shrink-0 rounded-2xl bg-[#E8F3FE] text-[#1E6FD9] inline-flex items-center justify-center">
          <Icon className="w-6 h-6" aria-hidden="true" />
        </span>
        <h3 id="home-popup-title" className="font-[family-name:var(--font-display)] font-bold text-[24px] sm:text-[26px] leading-tight">{title}</h3>
      </div>
      <button type="button" onClick={onClose} aria-label="Close" autoFocus className="w-11 h-11 shrink-0 rounded-xl border border-[#E3EDF7] text-[#5B6B82] inline-flex items-center justify-center hover:bg-[#F6FAFF]">
        <X className="w-5 h-5" aria-hidden="true" />
      </button>
    </div>
  );
}

// Training video — admin panel ki videos (Settings → Tutorial videos)
function TourBody({ biz, videos, onClose }: { biz: BusinessTab; videos: TutorialMap; onClose: () => void }) {
  const B = BUSINESSES[biz];
  const list = videos[biz] ?? [];
  return (
    <>
      <PopupHead icon={B.icon} title={`${B.label} — training video`} onClose={onClose} />
      <p className="mt-3 text-[15px] text-[#5B6B82]">See the {B.tour} app being used, step by step (in Hindi).</p>
      {list.length === 0 ? (
        <p className="mt-6 text-center text-[#5B6B82] py-8">The video is coming soon.</p>
      ) : (
        <div className="mt-4 flex flex-col gap-5">
          {list.map((v) => (
            <div key={v.id}>
              <TutorialPlayer id={v.id} title={v.title} />
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold text-[#0B2545]">{v.title}</p>
                <a href={youTubeLink(v.id)} target="_blank" rel="noreferrer" className="text-sm font-medium text-[#1558B0] underline">
                  Open in YouTube
                </a>
              </div>
            </div>
          ))}
        </div>
      )}
      <a href={B.register} className="mt-6 inline-flex items-center h-12 px-5 rounded-xl bg-[#1E6FD9] hover:bg-[#1558B0] text-white font-semibold transition">
        Start free trial
      </a>
    </>
  );
}
