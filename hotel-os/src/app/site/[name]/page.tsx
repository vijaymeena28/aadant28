import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { CSSProperties } from "react";
import {
  ArrowUpRight, Bath, BedDouble, CalendarDays, Car, Check, Clock, Coffee, ConciergeBell, Dumbbell, Fan, Heater, Laptop, LogIn, LogOut, Mail, MapPin,
  MessageCircle, Mountain, Phone, Refrigerator, ShieldCheck, Shirt, ShowerHead, Snowflake, Sofa, Tv, Users, Wifi, Zap, type LucideIcon,
} from "lucide-react";
import { getPublicSite, type PublicSite } from "@/lib/hotel/site";
import { SITE_NAME_RE, siteThemeVars } from "@/lib/hotel/site-rules";
import { Gallery } from "./gallery";
import { SiteMotion } from "./site-motion";
import { StayPicker } from "./stay-picker";

// Hotel ki apni website — aadant28.in/<name> (restro-os middleware yahan bhejta hai; purana /hotel/site/<name> chhote pate pe redirect). Bina login. Data 5 minute cache (lib/hotel/site.ts).
// "Book now" wahi booking request form kholta hai jo reception ke QR se khulta hai (/hotel/b/<token>).
// Rang owner ke chune theme se (--s-* variables), fonts layout.tsx se, halchal site-motion.tsx + globals.css se.
type Props = { params: Promise<{ name: string }> };

async function load(name: string) {
  return SITE_NAME_RE.test(name) ? getPublicSite(name) : null;
}

const inr = (n: number) => `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;

// "14:00" → "2:00 PM"
function clock(t: string) {
  const m = t.match(/^(\d{1,2}):(\d{2})/);
  if (!m) return t;
  const h = Number(m[1]);
  return `${h % 12 || 12}:${m[2]} ${h < 12 ? "AM" : "PM"}`;
}

// 10 ank ka Indian mobile → wa.me/91…; desh ka code pehle se ho toh waisa hi
function waLink(num: string, hotel: string) {
  const d = num.replace(/\D/g, "");
  if (d.length < 10) return null;
  return `https://wa.me/${d.length === 10 ? `91${d}` : d}?text=${encodeURIComponent(`Hello ${hotel}, I would like to book a room.`)}`;
}

// Public pata (restro-os ka domain) — hotel site wahin chhote pate pe khulti hai
const PUBLIC_SITE = "https://www.aadant28.in";

const safeUrl = (u: string | null) => (u && /^https:\/\//.test(u) ? u : null);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { name } = await params;
  const s = await load(name);
  if (!s) return { title: "Website not available", robots: { index: false, follow: false } };
  const where = s.hotel.city ? ` in ${s.hotel.city}` : "";
  const description = (s.tagline || s.about || `Rooms, rates and booking at ${s.hotel.name}${where}.`).replace(/\s+/g, " ").slice(0, 160);
  return {
    title: `${s.hotel.name}${where} — rooms and booking`,
    description,
    // Google mein aaye — asli pata chhota wala (aadant28.in/<name>), andar ka /hotel/site/<name> nahi
    robots: { index: true, follow: true },
    alternates: { canonical: `${PUBLIC_SITE}/${s.name}` },
    openGraph: { title: s.hotel.name, description, type: "website", url: `${PUBLIC_SITE}/${s.name}`, images: s.coverUrl ? [s.coverUrl] : undefined },
  };
}

function jsonLd(s: PublicSite) {
  const rates = s.roomTypes.map((t) => t.rate).filter((r) => r > 0);
  return {
    "@context": "https://schema.org",
    "@type": "Hotel",
    name: s.hotel.name,
    description: s.tagline || undefined,
    image: s.coverUrl || undefined,
    telephone: s.hotel.phone || undefined,
    address: s.hotel.address || s.hotel.city ? { "@type": "PostalAddress", streetAddress: s.hotel.address || undefined, addressLocality: s.hotel.city || undefined, addressCountry: "IN" } : undefined,
    checkinTime: s.hotel.checkInTime,
    checkoutTime: s.hotel.checkOutTime,
    priceRange: rates.length ? `${inr(Math.min(...rates))} - ${inr(Math.max(...rates))}` : undefined,
  };
}

// Suvidha ke naam se icon ("Free WiFi" → Wifi). Na mile toh sahi ka nishaan.
const AMENITY_ICONS: [RegExp, LucideIcon][] = [
  [/wi-?fi|internet/i, Wifi],
  [/\bac\b|a\/c|air.?con/i, Snowflake],
  [/\btv\b|television/i, Tv],
  [/breakfast|coffee|tea|kettle/i, Coffee],
  [/park/i, Car],
  [/geyser|hot water|shower/i, ShowerHead],
  [/bath/i, Bath],
  [/fridge|refrigerator|mini.?bar/i, Refrigerator],
  [/power|backup|generator|inverter/i, Zap],
  [/laundry|iron/i, Shirt],
  [/view|balcony|mountain|terrace/i, Mountain],
  [/gym|fitness/i, Dumbbell],
  [/desk|work/i, Laptop],
  [/cctv|security|safe|locker/i, ShieldCheck],
  [/room service|housekeeping|reception/i, ConciergeBell],
  [/sofa|seating|living/i, Sofa],
  [/heater/i, Heater],
  [/\bfan\b/i, Fan],
  [/bed|king|queen/i, BedDouble],
];
function amenityIcon(name: string): LucideIcon {
  return AMENITY_ICONS.find(([re]) => re.test(name))?.[1] ?? Check;
}

// Hero / section ke hisson ko ek ke baad ek aane ke liye der (globals.css: --d)
const delay = (ms: number) => ({ "--d": `${ms}ms` }) as CSSProperties;

function Eyebrow({ children, dark = false }: { children: React.ReactNode; dark?: boolean }) {
  return (
    <p className={`flex items-center gap-3 text-xs font-semibold uppercase tracking-[0.26em] ${dark ? "text-[var(--s-glow)]" : "text-[var(--s-accent)]"}`}>
      <span className={`h-px w-10 ${dark ? "bg-[var(--s-glow)]" : "bg-[var(--s-accent)]"}`} aria-hidden="true" />
      {children}
    </p>
  );
}

export default async function HotelSitePage({ params }: Props) {
  const { name } = await params;
  const s = await load(name);
  if (!s) notFound();
  const h = s.hotel;
  const book = s.bookToken ? `/b/${s.bookToken}` : null;
  const wa = h.whatsapp ? waLink(h.whatsapp, h.name) : null;
  const tel = h.phone ? `tel:${h.phone.replace(/[^\d+]/g, "")}` : null;
  const map = safeUrl(s.mapUrl);
  const place = [h.address, h.city].filter(Boolean).join(", ");
  const from = s.roomTypes.length ? Math.min(...s.roomTypes.map((t) => t.rate)) : null;
  const about = (s.about || "").split(/\n+/).map((p) => p.trim()).filter(Boolean);
  // Saare room types ki suvidhayein ek jagah (naam ek jaisa ho toh ek baar)
  const comforts = [...new Map(s.roomTypes.flatMap((t) => t.amenities).map((a) => [a.trim().toLowerCase(), a.trim()])).values()].filter(Boolean).slice(0, 12);
  const year = new Date().getFullYear();
  // Lamba naam ho toh chhota akshar — hero toote nahi
  const nameSize = h.name.length > 30 ? "text-4xl sm:text-5xl md:text-6xl" : h.name.length > 18 ? "text-[2.75rem] sm:text-6xl md:text-7xl" : "text-5xl sm:text-7xl md:text-8xl";

  const btn = "inline-flex items-center justify-center gap-2 rounded-full px-7 py-3.5 text-sm font-semibold transition duration-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2";
  const primary = `${btn} bg-[var(--s-accent)] text-white shadow-[0_12px_30px_-12px_var(--s-accent)] hover:bg-[var(--s-accent2)] focus-visible:ring-[var(--s-accent)]`;
  const glass = `${btn} border border-white/35 bg-white/10 text-white backdrop-blur hover:bg-white/20 focus-visible:ring-white focus-visible:ring-offset-0`;
  const outline = `${btn} border border-[var(--s-line)] bg-white text-slate-900 hover:border-slate-400 focus-visible:ring-[var(--s-accent)]`;
  const h2 = "site-display mt-4 text-4xl font-medium leading-[1.08] tracking-tight md:text-5xl";
  const fact = "flex items-center gap-3.5 px-5 py-4";
  const factLabel = "text-[11px] font-semibold uppercase tracking-[0.18em] text-white/60";
  const dot = "flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white text-[var(--s-accent)] ring-1 ring-[var(--s-line)]";

  return (
    <main style={siteThemeVars(s.theme) as CSSProperties} className="min-h-screen bg-white text-slate-900">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd(s)).replace(/</g, "\\u003c") }} />
      <SiteMotion />
      {/* Bina JS: patti upar hi rahe (safed akshar halke hisson pe na aayein) */}
      <noscript><style dangerouslySetInnerHTML={{ __html: "#site-header{position:absolute}" }} /></noscript>

      <header id="site-header" data-scrolled="false" className="site-header fixed inset-x-0 top-0 z-40">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-5">
          <a href="#top" className="flex min-w-0 items-center gap-3">
            {h.logo && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={h.logo} alt="" className="h-10 w-10 shrink-0 rounded-full object-cover ring-2 ring-white/40" />
            )}
            <span className="site-display truncate text-xl font-semibold tracking-tight">{h.name}</span>
          </a>
          <nav aria-label="Sections" className="hidden items-center gap-8 text-sm font-medium md:flex">
            {about.length > 0 && <a href="#about" className="opacity-85 transition hover:opacity-100">About</a>}
            {s.roomTypes.length > 0 && <a href="#rooms" className="opacity-85 transition hover:opacity-100">Rooms</a>}
            {s.gallery.length > 0 && <a href="#gallery" className="opacity-85 transition hover:opacity-100">Photos</a>}
            <a href="#contact" className="opacity-85 transition hover:opacity-100">Contact</a>
          </nav>
          {book ? (
            <Link href={book} className={`${primary} !px-5 !py-2.5`}>Book now</Link>
          ) : tel ? (
            <a href={tel} className={`${primary} !px-5 !py-2.5`}><Phone className="h-4 w-4" aria-hidden="true" /> Call</a>
          ) : null}
        </div>
      </header>

      <section id="top" className="relative isolate flex min-h-[90svh] flex-col justify-end overflow-hidden bg-[var(--s-ink)] text-white md:min-h-[46rem]">
        {s.coverUrl ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={s.coverUrl} alt={h.name} fetchPriority="high" className="site-kenburns absolute inset-0 -z-20 h-full w-full object-cover" />
            <div className="absolute inset-0 -z-10 bg-black/30 bg-[linear-gradient(to_top,var(--s-deep)_3%,transparent_70%),linear-gradient(to_right,rgba(0,0,0,0.6),transparent_72%)] md:bg-transparent" aria-hidden="true" />
            <div className="absolute inset-x-0 top-0 -z-10 h-44 bg-gradient-to-b from-black/60 to-transparent" aria-hidden="true" />
          </>
        ) : (
          <div className="absolute inset-0 -z-10" aria-hidden="true">
            <div className="absolute -right-40 -top-48 h-[40rem] w-[40rem] rounded-full bg-[var(--s-accent)] opacity-45 blur-[130px]" />
            <div className="absolute -bottom-56 -left-32 h-[32rem] w-[32rem] rounded-full bg-[var(--s-glow)] opacity-15 blur-[120px]" />
            <div className="absolute right-[-10rem] top-1/2 hidden h-[46rem] w-[46rem] -translate-y-1/2 rounded-full border border-white/10 lg:block" />
            <div className="absolute right-[-2rem] top-1/2 hidden h-[30rem] w-[30rem] -translate-y-1/2 rounded-full border border-white/10 lg:block" />
          </div>
        )}

        <div className="mx-auto w-full max-w-6xl px-5 pb-8 pt-32 md:pb-12">
          <div className="max-w-4xl">
            <div className="site-rise">
              <Eyebrow dark>{h.city || "Welcome"}</Eyebrow>
            </div>
            <h1 className={`site-display site-rise mt-5 text-balance font-medium leading-[1.02] tracking-tight ${nameSize}`} style={delay(90)}>{h.name}</h1>
            {s.tagline && <p className="site-rise mt-6 max-w-xl text-lg leading-relaxed text-white/85 md:text-xl" style={delay(180)}>{s.tagline}</p>}
            <div className="site-rise mt-9 flex flex-wrap gap-3" style={delay(270)}>
              {s.roomTypes.length > 0 && <a href="#rooms" className={book ? primary : glass}><BedDouble className="h-4 w-4" aria-hidden="true" /> See the rooms</a>}
              {!book && tel && <a href={tel} className={glass}><Phone className="h-4 w-4" aria-hidden="true" /> Call the hotel</a>}
              {wa && <a href={wa} target="_blank" rel="noopener noreferrer" className={glass}><MessageCircle className="h-4 w-4" aria-hidden="true" /> WhatsApp</a>}
            </div>
            {s.bookToken && (
              <div className="site-rise mt-8 max-w-2xl" style={delay(330)}>
                <StayPicker token={s.bookToken} instant={!!s.instant} />
                {s.instant && (
                  <p className="mt-3 flex items-center gap-2 text-sm text-white/85">
                    <ShieldCheck className="h-4 w-4 shrink-0 text-[var(--s-glow)]" aria-hidden="true" />
                    {s.instant.percent === 100 ? "Pay online and your room is confirmed at once." : `Pay ${s.instant.percent}% online and your room is confirmed at once.`}
                  </p>
                )}
              </div>
            )}
          </div>

          <dl className="site-rise mt-12 grid grid-cols-2 overflow-hidden rounded-2xl border border-white/15 bg-black/30 backdrop-blur-md md:grid-cols-4 md:divide-x md:divide-white/15" style={delay(380)}>
            <div className={`${fact} border-b border-r border-white/15 md:border-b-0 md:border-r-0`}>
              <LogIn className="h-5 w-5 shrink-0 text-[var(--s-glow)]" aria-hidden="true" />
              <div className="min-w-0">
                <dt className={factLabel}>Check-in</dt>
                <dd className="truncate text-sm font-semibold">{clock(h.checkInTime)}</dd>
              </div>
            </div>
            <div className={`${fact} border-b border-white/15 md:border-b-0`}>
              <LogOut className="h-5 w-5 shrink-0 text-[var(--s-glow)]" aria-hidden="true" />
              <div className="min-w-0">
                <dt className={factLabel}>Check-out</dt>
                <dd className="truncate text-sm font-semibold">{clock(h.checkOutTime)}</dd>
              </div>
            </div>
            {from != null && (
              <div className={`${fact} border-r border-white/15 md:border-r-0`}>
                <BedDouble className="h-5 w-5 shrink-0 text-[var(--s-glow)]" aria-hidden="true" />
                <div className="min-w-0">
                  <dt className={factLabel}>Rooms from</dt>
                  <dd className="truncate text-sm font-semibold">{inr(from)} a night</dd>
                </div>
              </div>
            )}
            {h.phone && tel && (
              <div className={fact}>
                <Phone className="h-5 w-5 shrink-0 text-[var(--s-glow)]" aria-hidden="true" />
                <div className="min-w-0">
                  <dt className={factLabel}>Reception</dt>
                  <dd className="truncate text-sm font-semibold"><a href={tel} className="underline-offset-4 hover:underline">{h.phone}</a></dd>
                </div>
              </div>
            )}
          </dl>
        </div>
      </section>

      {about.length > 0 && (
        <section id="about" className="scroll-mt-16 py-20 md:py-28">
          <div className={`mx-auto grid max-w-6xl gap-12 px-5 md:items-center md:gap-16 ${s.gallery.length > 0 ? "md:grid-cols-2" : ""}`}>
            <div className={`site-reveal ${s.gallery.length > 0 ? "" : "mx-auto max-w-3xl"}`}>
              <Eyebrow>Welcome</Eyebrow>
              <h2 className={`${h2} text-[var(--s-ink)]`}>About <em className="text-[var(--s-accent)]">{h.name}</em></h2>
              <div className="mt-6 space-y-4 text-lg leading-relaxed text-slate-600">
                {about.map((p, i) => <p key={i}>{p}</p>)}
              </div>
              {s.roomTypes.length > 0 && <a href="#rooms" className={`${outline} mt-8`}>See the rooms <ArrowUpRight className="h-4 w-4" aria-hidden="true" /></a>}
            </div>
            {s.gallery.length > 0 && (
              <div className="site-reveal relative pb-10 pr-6 md:pb-14" style={delay(140)}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={s.gallery[0].url} alt={s.gallery[0].caption || `${h.name} photo`} loading="lazy" className="aspect-[4/5] w-[82%] rounded-[2rem] object-cover shadow-[0_40px_80px_-40px_rgba(15,23,42,0.55)]" />
                {s.gallery[1] && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={s.gallery[1].url} alt={s.gallery[1].caption || `${h.name} photo`} loading="lazy" className="absolute bottom-0 right-0 aspect-square w-[50%] rounded-[1.75rem] border-[10px] border-white object-cover shadow-[0_30px_60px_-30px_rgba(15,23,42,0.6)]" />
                )}
                <span className="absolute -left-3 top-8 -z-10 h-40 w-40 rounded-full bg-[var(--s-soft)]" aria-hidden="true" />
              </div>
            )}
          </div>
        </section>
      )}

      {s.roomTypes.length > 0 && (
        <section id="rooms" className="scroll-mt-16 bg-[var(--s-soft)] py-20 md:py-28">
          <div className="mx-auto max-w-6xl px-5">
            <div className="site-reveal">
              <Eyebrow>Stay with us</Eyebrow>
              <h2 className={`${h2} text-[var(--s-ink)]`}>Rooms</h2>
              <p className="mt-3 text-slate-600">Rates are for one night. Taxes are extra where they apply.</p>
            </div>
            <ul className="mt-12 space-y-8">
              {s.roomTypes.map((t, i) => (
                <li key={t.id} className="site-reveal overflow-hidden rounded-[2rem] border border-[var(--s-line)] bg-white shadow-[0_40px_80px_-60px_rgba(15,23,42,0.6)] md:grid md:grid-cols-2">
                  <div className={`group relative min-h-[16rem] overflow-hidden md:min-h-[24rem] ${i % 2 ? "md:order-2" : ""}`}>
                    {t.photos[0] ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={t.photos[0]} alt={t.name} loading="lazy" className="absolute inset-0 h-full w-full object-cover transition duration-700 ease-out group-hover:scale-105" />
                    ) : (
                      <div className="absolute inset-0 flex items-center justify-center bg-[var(--s-ink)] bg-[radial-gradient(circle_at_25%_20%,var(--s-accent),transparent_65%)]" aria-hidden="true">
                        <span className="site-display text-[9rem] font-medium leading-none text-white/20">{t.name.charAt(0)}</span>
                        <BedDouble className="absolute bottom-6 right-6 h-8 w-8 text-white/50" />
                      </div>
                    )}
                    {t.photos.length > 1 && <span className="absolute bottom-4 left-4 rounded-full bg-black/60 px-3 py-1 text-xs font-semibold text-white backdrop-blur">{t.photos.length} photos</span>}
                  </div>
                  <div className="flex flex-col p-7 md:p-10">
                    <h3 className="site-display text-3xl font-medium tracking-tight text-[var(--s-ink)]">{t.name}</h3>
                    <p className="mt-2 inline-flex items-center gap-2 text-sm text-slate-600">
                      <Users className="h-4 w-4" aria-hidden="true" />
                      Up to {t.maxAdults} adult{t.maxAdults === 1 ? "" : "s"}
                      {t.maxChildren > 0 ? `, ${t.maxChildren} child${t.maxChildren === 1 ? "" : "ren"}` : ""}
                    </p>
                    {t.description && <p className="mt-4 leading-relaxed text-slate-600">{t.description}</p>}
                    {t.amenities.length > 0 && (
                      <ul className="mt-5 grid grid-cols-2 gap-x-4 gap-y-2.5 text-sm text-slate-700">
                        {t.amenities.slice(0, 8).map((a) => {
                          const Icon = amenityIcon(a);
                          return (
                            <li key={a} className="flex items-center gap-2.5"><Icon className="h-4 w-4 shrink-0 text-[var(--s-accent)]" aria-hidden="true" /><span className="truncate">{a}</span></li>
                          );
                        })}
                      </ul>
                    )}
                    <div className="min-h-7 flex-1" aria-hidden="true" />
                    <div className="flex flex-wrap items-end justify-between gap-4 border-t border-[var(--s-line)] pt-6">
                      <p>
                        <span className="block text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500">Per night</span>
                        <span className="site-display text-4xl font-medium text-[var(--s-ink)]">{inr(t.rate)}</span>
                      </p>
                      {book ? (
                        <Link href={`${book}?type=${t.id}`} className={primary}>Book this room</Link>
                      ) : tel ? (
                        <a href={tel} className={primary}><Phone className="h-4 w-4" aria-hidden="true" /> Call to book</a>
                      ) : null}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      {comforts.length >= 3 && (
        <section aria-labelledby="comforts-h" className="relative isolate overflow-hidden bg-[var(--s-ink)] py-20 text-white md:py-24">
          <div className="absolute -left-40 top-0 -z-10 h-[28rem] w-[28rem] rounded-full bg-[var(--s-accent)] opacity-25 blur-[120px]" aria-hidden="true" />
          <div className="mx-auto max-w-6xl px-5">
            <div className="site-reveal">
              <Eyebrow dark>In your room</Eyebrow>
              <h2 id="comforts-h" className={h2}>Comforts you get</h2>
            </div>
            <ul className="site-reveal mt-10 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4" style={delay(120)}>
              {comforts.map((a) => {
                const Icon = amenityIcon(a);
                return (
                  <li key={a} className="flex items-center gap-3.5 rounded-2xl border border-white/10 bg-white/5 px-4 py-4">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/10 text-[var(--s-glow)]"><Icon className="h-5 w-5" aria-hidden="true" /></span>
                    <span className="min-w-0 text-sm font-medium leading-snug">{a}</span>
                  </li>
                );
              })}
            </ul>
          </div>
        </section>
      )}

      {s.gallery.length > 0 && (
        <section id="gallery" className="scroll-mt-16 py-20 md:py-28">
          <div className="mx-auto max-w-6xl px-5">
            <div className="site-reveal">
              <Eyebrow>Photos</Eyebrow>
              <h2 className={`${h2} text-[var(--s-ink)]`}>A look around</h2>
            </div>
            <div className="site-reveal mt-10" style={delay(120)}>
              <Gallery photos={s.gallery} name={h.name} />
            </div>
          </div>
        </section>
      )}

      <section id="contact" className="scroll-mt-16 bg-[var(--s-soft)] py-20 md:py-28">
        <div className={`mx-auto grid max-w-6xl gap-10 px-5 md:items-center md:gap-16 ${place ? "md:grid-cols-2" : ""}`}>
          <div className="site-reveal">
            <Eyebrow>Visit us</Eyebrow>
            <h2 className={`${h2} text-[var(--s-ink)]`}>Find us</h2>
            <ul className="mt-8 space-y-5 text-slate-700">
              {place && (
                <li className="flex gap-4"><span className={dot}><MapPin className="h-5 w-5" aria-hidden="true" /></span><span className="pt-2.5">{place}</span></li>
              )}
              {h.phone && tel && (
                <li className="flex gap-4"><span className={dot}><Phone className="h-5 w-5" aria-hidden="true" /></span><a href={tel} className="pt-2.5 font-semibold underline-offset-4 hover:underline">{h.phone}</a></li>
              )}
              <li className="flex gap-4"><span className={dot}><Clock className="h-5 w-5" aria-hidden="true" /></span><span className="pt-2.5">Check-in {clock(h.checkInTime)} · Check-out {clock(h.checkOutTime)}</span></li>
              {h.email && (
                <li className="flex gap-4"><span className={dot}><Mail className="h-5 w-5" aria-hidden="true" /></span><a href={`mailto:${h.email}`} className="break-all pt-2.5 underline-offset-4 hover:underline">{h.email}</a></li>
              )}
            </ul>
            <div className="mt-9 flex flex-wrap gap-3">
              {map && <a href={map} target="_blank" rel="noopener noreferrer" className={primary}><MapPin className="h-4 w-4" aria-hidden="true" /> Open in Google Maps</a>}
              {wa && <a href={wa} target="_blank" rel="noopener noreferrer" className={outline}><MessageCircle className="h-4 w-4" aria-hidden="true" /> WhatsApp</a>}
              {safeUrl(h.instagram) && <a href={safeUrl(h.instagram)!} target="_blank" rel="noopener noreferrer" className={outline}>Instagram</a>}
              {safeUrl(h.facebook) && <a href={safeUrl(h.facebook)!} target="_blank" rel="noopener noreferrer" className={outline}>Facebook</a>}
            </div>
          </div>
          {place && (
            <div className="site-reveal overflow-hidden rounded-[2rem] border border-[var(--s-line)] bg-white shadow-[0_40px_80px_-50px_rgba(15,23,42,0.5)]" style={delay(140)}>
              <iframe
                title={`Map showing ${h.name}`}
                // Sirf pata (naam nahi) — naam se khoj mein aas-paas ke doosre hotel dikhte hain
                src={`https://www.google.com/maps?q=${encodeURIComponent(place)}&output=embed`}
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
                className="block h-80 w-full border-0 md:h-[26rem]"
              />
            </div>
          )}
        </div>
      </section>

      <section aria-labelledby="stay-h" className="relative isolate overflow-hidden bg-[var(--s-ink)] py-20 text-white md:py-24">
        <div className="absolute -right-40 -top-40 -z-10 h-[34rem] w-[34rem] rounded-full bg-[var(--s-accent)] opacity-30 blur-[130px]" aria-hidden="true" />
        <div className="site-reveal mx-auto max-w-3xl px-5 text-center">
          <h2 id="stay-h" className="site-display text-4xl font-medium leading-[1.08] tracking-tight md:text-6xl">Book your stay</h2>
          <p className="mx-auto mt-5 max-w-xl text-lg leading-relaxed text-white/80">
            {book && s.instant
              ? "Choose your dates and room, pay the advance online, and your room is confirmed at once. You get a page with your booking number."
              : book
              ? "Choose your dates and room, and send a booking request. The hotel confirms it, and you get a page to follow your booking."
              : "Call or message the hotel to book your room."}
          </p>
          <div className="mt-9 flex flex-wrap justify-center gap-3">
            {book && <Link href={book} className={primary}><CalendarDays className="h-4 w-4" aria-hidden="true" /> Book now</Link>}
            {tel && <a href={tel} className={glass}><Phone className="h-4 w-4" aria-hidden="true" /> Call the hotel</a>}
            {wa && <a href={wa} target="_blank" rel="noopener noreferrer" className={glass}><MessageCircle className="h-4 w-4" aria-hidden="true" /> WhatsApp</a>}
          </div>
        </div>
      </section>

      {/* Phone pe neeche chipki "Book now" patti ke liye jagah */}
      <footer className={`bg-[var(--s-deep)] pt-14 text-white ${book || tel ? "pb-28 md:pb-10" : "pb-10"}`}>
        <div className="mx-auto flex max-w-6xl flex-col gap-8 px-5 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="site-display text-3xl font-medium tracking-tight">{h.name}</p>
            {s.tagline && <p className="mt-2 max-w-md text-sm text-white/60">{s.tagline}</p>}
          </div>
          <nav aria-label="Footer" className="flex flex-wrap gap-x-7 gap-y-2 text-sm text-white/75">
            {s.roomTypes.length > 0 && <a href="#rooms" className="hover:text-white">Rooms</a>}
            {s.gallery.length > 0 && <a href="#gallery" className="hover:text-white">Photos</a>}
            <a href="#contact" className="hover:text-white">Contact</a>
          </nav>
        </div>
        <div className="mx-auto mt-10 max-w-6xl px-5"><p className="border-t border-white/10 pt-6 text-xs text-white/50">
          © {year} {h.name} · Website by{" "}
          <a href="https://www.aadant28.in/hotel-software" className="font-semibold text-white/75 hover:text-white">AADANT28</a>
        </p></div>
      </footer>

      {(book || tel) && (
        <div className="fixed inset-x-0 bottom-0 z-30 flex gap-2 border-t border-slate-200 bg-white/95 px-3 pt-3 backdrop-blur md:hidden" style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}>
          {tel && <a href={tel} className={`${btn} flex-1 border border-slate-300 !px-4 text-slate-900`}><Phone className="h-4 w-4" aria-hidden="true" /> Call</a>}
          {book && <Link href={book} className={`${primary} flex-[2] !px-4`}>Book now</Link>}
        </div>
      )}
    </main>
  );
}
