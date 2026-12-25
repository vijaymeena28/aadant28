import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { CSSProperties } from "react";
import { ArrowUpRight, CalendarDays, Clock, Mail, MapPin, MessageCircle, Phone, UtensilsCrossed } from "lucide-react";
import { getPublicSite, type PublicSite } from "@/lib/my-site";
import { getPublicMenu } from "@/lib/menu-cache";
import { BOOK_MAX_DAYS_AHEAD, BOOK_MAX_GUESTS, BOOK_NOTE_MAX, SITE_NAME_RE, siteThemeVars } from "@/lib/my-site-rules";
import { BookForm } from "./book-form";
import { Gallery } from "./gallery";
import { FoodMark, MenuBrowser, type SiteDish } from "./menu-browser";
import { SiteMotion } from "./site-motion";
import { SITE_URL } from "@/lib/site";

// Restaurant ki apni website — aadant28.in/<name> (middleware.ts yahan bhejta hai; purana /site/<name> chhote pate pe redirect). Bina login. Site ka data 5 minute cache (lib/my-site.ts), menu
// wahi cache jo QR menu ka hai (owner menu badle toh turant naya). "Book a table" = request, restaurant Confirm kare tab pakki.
// Rang owner ke chune theme se (--s-* variables), fonts layout.tsx se, halchal site-motion.tsx + globals.css se.
type Props = { params: Promise<{ name: string }> };

async function load(name: string) {
  return SITE_NAME_RE.test(name) ? getPublicSite(name) : null;
}

type Dish = SiteDish;

// Customer wala menu (sirf chalu category + available dish) — site ke kaam ki cheezein
async function loadMenu(s: PublicSite) {
  const cats = await getPublicMenu(s.restaurantId, s.outletId);
  return cats.map((c) => ({
    id: c.id,
    name: c.name,
    dishes: c.items.map((i): Dish => {
      const variants = i.variants.map((v) => ({ id: v.id, name: v.name, price: Number(v.price) })).filter((v) => v.price > 0);
      const sizes = variants.map((v) => v.price);
      return {
        variants,
        addons: i.addons.map((a) => ({ id: a.id, name: a.name, price: Number(a.price) })),
        id: i.id,
        name: i.name,
        description: i.description,
        image: i.image,
        food: i.foodType,
        // Size ho toh sabse sasta ("from")
        price: sizes.length ? Math.min(...sizes) : Number(i.basePrice),
        from: sizes.length > 1,
        best: i.isBestseller,
        chef: i.isChefSpecial,
      };
    }),
  }));
}

function money(n: number, currency: string) {
  const text = n.toLocaleString("en-IN", { maximumFractionDigits: 2 });
  return currency === "INR" ? `₹${text}` : `${currency} ${text}`;
}

// 10 ank ka Indian mobile → wa.me/91…; desh ka code pehle se ho toh waisa hi
function waLink(num: string, business: string) {
  const d = num.replace(/\D/g, "");
  if (d.length < 10) return null;
  return `https://wa.me/${d.length === 10 ? `91${d}` : d}?text=${encodeURIComponent(`Hello ${business}, I have a question.`)}`;
}

const safeUrl = (u: string | null) => (u && /^https:\/\//.test(u) ? u : null);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { name } = await params;
  const s = await load(name);
  if (!s) return { title: { absolute: "Website not available" }, robots: { index: false, follow: false } };
  const b = s.business;
  const where = b.city ? ` in ${b.city}` : "";
  const description = (s.tagline || s.about || `Menu, photos and table booking at ${b.name}${where}.`).replace(/\s+/g, " ").slice(0, 160);
  return {
    // Restaurant ka apna title — "| AADANT28" nahi
    title: { absolute: `${b.name}${where} — menu and table booking` },
    description,
    // Google mein aaye — asli pata chhota wala (aadant28.in/<name>), purana /site/<name> nahi
    robots: { index: true, follow: true },
    alternates: { canonical: `${SITE_URL}/${s.name}` },
    openGraph: { title: b.name, description, type: "website", siteName: b.name, url: `/${s.name}`, images: s.coverUrl ? [s.coverUrl] : [] },
    twitter: { card: s.coverUrl ? "summary_large_image" : "summary", title: b.name, description, images: s.coverUrl ? [s.coverUrl] : [] },
  };
}

function jsonLd(s: PublicSite) {
  const b = s.business;
  return {
    "@context": "https://schema.org",
    "@type": "Restaurant",
    name: b.name,
    description: s.tagline || undefined,
    image: s.coverUrl || undefined,
    telephone: b.phone || undefined,
    address: b.address || b.city ? { "@type": "PostalAddress", streetAddress: b.address || undefined, addressLocality: b.city || undefined, addressCountry: "IN" } : undefined,
    acceptsReservations: s.tableBooking,
  };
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

export default async function RestaurantSitePage({ params }: Props) {
  const { name } = await params;
  const s = await load(name);
  if (!s) notFound();
  const b = s.business;
  const menu = await loadMenu(s);
  const hasMenu = menu.length > 0;
  // Parcel order: owner ne chalu kiya ho aur payment ka tareeka ho (lib/my-site.ts)
  const ordering = s.takeaway && hasMenu;
  const dishes = menu.flatMap((c) => c.dishes);
  // "Guest favourites" — bestseller / chef's special (photo wali pehle)
  const stars = dishes.filter((d) => d.best || d.chef).sort((a, z) => Number(!!z.image) - Number(!!a.image)).slice(0, 10);
  // Cover photo na ho toh hero mein dish ki photos
  const plates = s.coverUrl ? [] : [...stars, ...dishes].filter((d, i, list) => d.image && list.findIndex((x) => x.id === d.id) === i).slice(0, 2);
  const wa = b.whatsapp ? waLink(b.whatsapp, b.name) : null;
  const tel = b.phone ? `tel:${b.phone.replace(/[^\d+]/g, "")}` : null;
  const map = safeUrl(s.mapUrl);
  const place = [b.address, b.city].filter(Boolean).join(", ");
  const about = (s.about || "").split(/\n+/).map((p) => p.trim()).filter(Boolean);
  const year = new Date().getFullYear();
  // Lamba naam ho toh chhota akshar — hero toote nahi
  const nameSize = b.name.length > 30 ? "text-4xl sm:text-5xl md:text-6xl" : b.name.length > 18 ? "text-[2.75rem] sm:text-6xl md:text-7xl" : "text-5xl sm:text-7xl md:text-8xl";

  const btn = "inline-flex items-center justify-center gap-2 rounded-full px-7 py-3.5 text-sm font-semibold transition duration-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2";
  const primary = `${btn} bg-[var(--s-accent)] text-white shadow-[0_12px_30px_-12px_var(--s-accent)] hover:bg-[var(--s-accent2)] focus-visible:ring-[var(--s-accent)]`;
  const glass = `${btn} border border-white/35 bg-white/10 text-white backdrop-blur hover:bg-white/20 focus-visible:ring-white focus-visible:ring-offset-0`;
  const outline = `${btn} border border-[var(--s-line)] bg-white text-slate-900 hover:border-slate-400 focus-visible:ring-[var(--s-accent)]`;
  const h2 = "site-display mt-4 text-4xl font-medium leading-[1.08] tracking-tight md:text-5xl";

  return (
    <main style={siteThemeVars(s.theme) as CSSProperties} className="min-h-screen bg-white text-slate-900">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd(s)).replace(/</g, "\\u003c") }} />
      <SiteMotion />
      {/* Bina JS: patti upar hi rahe (safed akshar halke hisson pe na aayein) */}
      <noscript><style dangerouslySetInnerHTML={{ __html: "#site-header{position:absolute}" }} /></noscript>

      <header id="site-header" data-scrolled="false" className="site-header fixed inset-x-0 top-0 z-40">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-5">
          <a href="#top" className="flex min-w-0 items-center gap-3">
            {b.logo && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={b.logo} alt="" className="h-10 w-10 shrink-0 rounded-full object-cover ring-2 ring-white/40" />
            )}
            <span className="site-display truncate text-xl font-semibold tracking-tight">{b.name}</span>
          </a>
          <nav aria-label="Sections" className="hidden items-center gap-8 text-sm font-medium md:flex">
            {about.length > 0 && <a href="#about" className="opacity-85 transition hover:opacity-100">About</a>}
            {hasMenu && <a href="#menu" className="opacity-85 transition hover:opacity-100">Menu</a>}
            {s.gallery.length > 0 && <a href="#gallery" className="opacity-85 transition hover:opacity-100">Photos</a>}
            <a href="#contact" className="opacity-85 transition hover:opacity-100">Contact</a>
          </nav>
          {s.tableBooking ? (
            <a href="#book" className={`${primary} !px-5 !py-2.5`}>Book a table</a>
          ) : tel ? (
            <a href={tel} className={`${primary} !px-5 !py-2.5`}><Phone className="h-4 w-4" aria-hidden="true" /> Call</a>
          ) : null}
        </div>
      </header>

      <section id="top" className="relative isolate flex min-h-[90svh] flex-col justify-end overflow-hidden bg-[var(--s-ink)] text-white md:min-h-[46rem]">
        {s.coverUrl ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={s.coverUrl} alt={b.name} fetchPriority="high" className="site-kenburns absolute inset-0 -z-20 h-full w-full object-cover" />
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
        {plates.length > 0 && (
          <div className="pointer-events-none absolute right-[5%] top-1/2 hidden -translate-y-[46%] lg:block" aria-hidden="true">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={plates[0].image!} alt="" className="site-rise h-[23rem] w-[23rem] rounded-full object-cover shadow-[0_40px_80px_-30px_rgba(0,0,0,0.8)] ring-[10px] ring-white/10" style={delay(200)} />
            {plates[1] && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={plates[1].image!} alt="" className="site-rise absolute -bottom-10 -left-20 h-44 w-44 rounded-full object-cover shadow-[0_30px_60px_-24px_rgba(0,0,0,0.8)] ring-8 ring-[var(--s-ink)]" style={delay(380)} />
            )}
          </div>
        )}

        <div className="mx-auto w-full max-w-6xl px-5 pb-8 pt-32 md:pb-12">
          <div className={plates.length > 0 ? "lg:max-w-[56%]" : "max-w-4xl"}>
            <div className="site-rise">
              <Eyebrow dark>{b.city || "Welcome"}</Eyebrow>
            </div>
            <h1 className={`site-display site-rise mt-5 text-balance font-medium leading-[1.02] tracking-tight ${nameSize}`} style={delay(90)}>{b.name}</h1>
            {s.tagline && <p className="site-rise mt-6 max-w-xl text-lg leading-relaxed text-white/85 md:text-xl" style={delay(180)}>{s.tagline}</p>}
            <div className="site-rise mt-9 flex flex-wrap gap-3" style={delay(270)}>
              {s.tableBooking && <a href="#book" className={primary}><CalendarDays className="h-4 w-4" aria-hidden="true" /> Book a table</a>}
              {hasMenu && <a href="#menu" className={glass}><UtensilsCrossed className="h-4 w-4" aria-hidden="true" /> {ordering ? "Order online" : "See the menu"}</a>}
              {!s.tableBooking && tel && <a href={tel} className={glass}><Phone className="h-4 w-4" aria-hidden="true" /> Call</a>}
              {wa && <a href={wa} target="_blank" rel="noopener noreferrer" className={glass}><MessageCircle className="h-4 w-4" aria-hidden="true" /> WhatsApp</a>}
            </div>
          </div>

          {(s.timings || b.phone || place) && (
            <dl className="site-rise mt-12 grid overflow-hidden rounded-2xl border border-white/15 bg-black/30 backdrop-blur-md sm:grid-cols-3 sm:divide-x sm:divide-white/15" style={delay(380)}>
              {s.timings && (
                <div className="flex items-center gap-3.5 border-b border-white/15 px-5 py-4 sm:border-b-0">
                  <Clock className="h-5 w-5 shrink-0 text-[var(--s-glow)]" aria-hidden="true" />
                  <div className="min-w-0">
                    <dt className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/60">Open</dt>
                    <dd className="truncate text-sm font-semibold">{s.timings}</dd>
                  </div>
                </div>
              )}
              {b.phone && tel && (
                <div className="flex items-center gap-3.5 border-b border-white/15 px-5 py-4 sm:border-b-0">
                  <Phone className="h-5 w-5 shrink-0 text-[var(--s-glow)]" aria-hidden="true" />
                  <div className="min-w-0">
                    <dt className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/60">Call us</dt>
                    <dd className="truncate text-sm font-semibold"><a href={tel} className="underline-offset-4 hover:underline">{b.phone}</a></dd>
                  </div>
                </div>
              )}
              {place && (
                <div className="flex items-center gap-3.5 px-5 py-4">
                  <MapPin className="h-5 w-5 shrink-0 text-[var(--s-glow)]" aria-hidden="true" />
                  <div className="min-w-0">
                    <dt className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/60">Find us</dt>
                    <dd className="truncate text-sm font-semibold"><a href="#contact" className="underline-offset-4 hover:underline">{place}</a></dd>
                  </div>
                </div>
              )}
            </dl>
          )}
        </div>
      </section>

      {about.length > 0 && (
        <section id="about" className="scroll-mt-16 py-20 md:py-28">
          <div className={`mx-auto grid max-w-6xl gap-12 px-5 md:items-center md:gap-16 ${s.gallery.length > 0 ? "md:grid-cols-2" : ""}`}>
            <div className={`site-reveal ${s.gallery.length > 0 ? "" : "mx-auto max-w-3xl"}`}>
              <Eyebrow>Our story</Eyebrow>
              <h2 className={`${h2} text-[var(--s-ink)]`}>About <em className="text-[var(--s-accent)]">{b.name}</em></h2>
              <div className="mt-6 space-y-4 text-lg leading-relaxed text-slate-600">
                {about.map((p, i) => <p key={i}>{p}</p>)}
              </div>
              {hasMenu && <a href="#menu" className={`${outline} mt-8`}>See the menu <ArrowUpRight className="h-4 w-4" aria-hidden="true" /></a>}
            </div>
            {s.gallery.length > 0 && (
              <div className="site-reveal relative pb-10 pr-6 md:pb-14" style={delay(140)}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={s.gallery[0].url} alt={s.gallery[0].caption || `${b.name} photo`} loading="lazy" className="aspect-[4/5] w-[82%] rounded-[2rem] object-cover shadow-[0_40px_80px_-40px_rgba(15,23,42,0.55)]" />
                {s.gallery[1] && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={s.gallery[1].url} alt={s.gallery[1].caption || `${b.name} photo`} loading="lazy" className="absolute bottom-0 right-0 aspect-square w-[50%] rounded-[1.75rem] border-[10px] border-white object-cover shadow-[0_30px_60px_-30px_rgba(15,23,42,0.6)]" />
                )}
                <span className="absolute -left-3 top-8 -z-10 h-40 w-40 rounded-full bg-[var(--s-soft)]" aria-hidden="true" />
              </div>
            )}
          </div>
        </section>
      )}

      {stars.length >= 2 && (
        <section aria-labelledby="fav-h" className="relative isolate overflow-hidden bg-[var(--s-ink)] py-20 text-white md:py-24">
          <div className="absolute -left-40 top-0 -z-10 h-[28rem] w-[28rem] rounded-full bg-[var(--s-accent)] opacity-25 blur-[120px]" aria-hidden="true" />
          <div className="mx-auto max-w-6xl px-5">
            <div className="site-reveal">
              <Eyebrow dark>Most loved</Eyebrow>
              <h2 id="fav-h" className={h2}>Guest favourites</h2>
            </div>
          </div>
          <ul className="site-reveal site-scroll-x mx-auto mt-10 flex max-w-6xl snap-x gap-5 overflow-x-auto px-5 pb-2" style={delay(120)}>
            {stars.map((d) => (
              <li key={d.id} className="w-60 shrink-0 snap-start sm:w-64">
                <div className="group relative aspect-[4/5] overflow-hidden rounded-3xl bg-white/5 ring-1 ring-white/10">
                  {d.image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={d.image} alt="" loading="lazy" className="h-full w-full object-cover transition duration-700 ease-out group-hover:scale-105" />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center bg-[radial-gradient(circle_at_30%_20%,var(--s-accent),transparent_70%)]">
                      <span className="site-display text-8xl font-medium text-white/25" aria-hidden="true">{d.name.charAt(0)}</span>
                    </div>
                  )}
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent p-4 pt-16">
                    <p className="flex gap-2 font-semibold leading-snug"><FoodMark food={d.food} /> {d.name}</p>
                    <p className="mt-1 text-sm font-semibold text-[var(--s-glow)]">
                      {d.from && <span className="font-normal text-white/70">from </span>}
                      {money(d.price, b.currency)}
                    </p>
                  </div>
                  <span className="absolute left-3 top-3 rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-semibold text-slate-900">{d.best ? "Bestseller" : "Chef's special"}</span>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {hasMenu && (
        <section id="menu" className="scroll-mt-16 bg-[var(--s-soft)] py-20 md:py-28">
          <div className="mx-auto max-w-6xl px-5">
            <div className="site-reveal">
              <Eyebrow>Menu</Eyebrow>
              <h2 className={`${h2} text-[var(--s-ink)]`}>{ordering ? "Order for pickup" : "What we serve"}</h2>
              <p className="mt-3 text-slate-600">
                {ordering
                  ? `Add dishes, ${s.payOnline ? "pay online" : "place your order"} and collect it from ${b.name} when it is ready. Taxes are extra where they apply.`
                  : "Prices are for one plate. Taxes are extra where they apply."}
              </p>
            </div>
            <div className="mt-8">
              <MenuBrowser menu={menu} currency={b.currency} order={ordering ? { site: s.name, restaurant: b.name, payOnline: s.payOnline, payAtPickup: s.payAtPickup } : null} />
            </div>
          </div>
        </section>
      )}

      {s.gallery.length > 0 && (
        <section id="gallery" className="scroll-mt-16 py-20 md:py-28">
          <div className="mx-auto max-w-6xl px-5">
            <div className="site-reveal">
              <Eyebrow>Photos</Eyebrow>
              <h2 className={`${h2} text-[var(--s-ink)]`}>A look inside</h2>
            </div>
            <div className="site-reveal mt-10" style={delay(120)}>
              <Gallery photos={s.gallery} name={b.name} />
            </div>
          </div>
        </section>
      )}

      {s.tableBooking && (
        <section id="book" className="relative isolate scroll-mt-16 overflow-hidden bg-[var(--s-ink)] py-20 text-white md:py-28">
          <div className="absolute -right-40 -top-40 -z-10 h-[34rem] w-[34rem] rounded-full bg-[var(--s-accent)] opacity-30 blur-[130px]" aria-hidden="true" />
          <div className="mx-auto grid max-w-6xl gap-10 px-5 md:grid-cols-[1fr_1.25fr] md:items-center md:gap-16">
            <div className="site-reveal">
              <Eyebrow dark>Reservations</Eyebrow>
              <h2 className={h2}>Book a table</h2>
              <p className="mt-5 text-lg leading-relaxed text-white/80">
                {s.tableDeposit > 0
                  ? `Tell us when you are coming and how many guests. Pay a booking amount of ${money(s.tableDeposit, b.currency)} and your table is booked at once.`
                  : `Tell us when you are coming and how many guests. ${b.name} confirms your table by call or WhatsApp.`}
              </p>
              <ul className="mt-7 space-y-3 text-sm text-white/85">
                {s.timings && <li className="flex gap-3"><Clock className="mt-0.5 h-5 w-5 shrink-0 text-[var(--s-glow)]" aria-hidden="true" /> Open {s.timings}</li>}
                {b.phone && tel && <li className="flex gap-3"><Phone className="mt-0.5 h-5 w-5 shrink-0 text-[var(--s-glow)]" aria-hidden="true" /><span>Prefer to talk? <a href={tel} className="font-semibold underline underline-offset-4">{b.phone}</a></span></li>}
              </ul>
            </div>
            <div className="site-reveal" style={delay(140)}>
              <BookForm site={s.name} restaurant={b.name} maxGuests={BOOK_MAX_GUESTS} maxDays={BOOK_MAX_DAYS_AHEAD} noteMax={BOOK_NOTE_MAX} deposit={s.tableDeposit} currency={b.currency} />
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
                <li className="flex gap-4"><span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white text-[var(--s-accent)] ring-1 ring-[var(--s-line)]"><MapPin className="h-5 w-5" aria-hidden="true" /></span><span className="pt-2.5">{place}</span></li>
              )}
              {b.phone && tel && (
                <li className="flex gap-4"><span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white text-[var(--s-accent)] ring-1 ring-[var(--s-line)]"><Phone className="h-5 w-5" aria-hidden="true" /></span><a href={tel} className="pt-2.5 font-semibold underline-offset-4 hover:underline">{b.phone}</a></li>
              )}
              {s.timings && (
                <li className="flex gap-4"><span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white text-[var(--s-accent)] ring-1 ring-[var(--s-line)]"><Clock className="h-5 w-5" aria-hidden="true" /></span><span className="pt-2.5">{s.timings}</span></li>
              )}
              {b.email && (
                <li className="flex gap-4"><span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white text-[var(--s-accent)] ring-1 ring-[var(--s-line)]"><Mail className="h-5 w-5" aria-hidden="true" /></span><a href={`mailto:${b.email}`} className="break-all pt-2.5 underline-offset-4 hover:underline">{b.email}</a></li>
              )}
            </ul>
            <div className="mt-9 flex flex-wrap gap-3">
              {map && <a href={map} target="_blank" rel="noopener noreferrer" className={primary}><MapPin className="h-4 w-4" aria-hidden="true" /> Open in Google Maps</a>}
              {wa && <a href={wa} target="_blank" rel="noopener noreferrer" className={outline}><MessageCircle className="h-4 w-4" aria-hidden="true" /> WhatsApp</a>}
              {safeUrl(b.instagram) && <a href={safeUrl(b.instagram)!} target="_blank" rel="noopener noreferrer" className={outline}>Instagram</a>}
              {safeUrl(b.facebook) && <a href={safeUrl(b.facebook)!} target="_blank" rel="noopener noreferrer" className={outline}>Facebook</a>}
            </div>
          </div>
          {place && (
            <div className="site-reveal overflow-hidden rounded-[2rem] border border-[var(--s-line)] bg-white shadow-[0_40px_80px_-50px_rgba(15,23,42,0.5)]" style={delay(140)}>
              <iframe
                title={`Map showing ${b.name}`}
                // Sirf pata (naam nahi) — naam se khoj mein aas-paas ke doosre restaurant dikhte hain
                src={`https://www.google.com/maps?q=${encodeURIComponent(place)}&output=embed`}
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
                className="block h-80 w-full border-0 md:h-[26rem]"
              />
            </div>
          )}
        </div>
      </section>

      {/* Phone pe neeche chipki patti ke liye jagah */}
      <footer className={`bg-[var(--s-deep)] pt-14 text-white ${tel || s.tableBooking ? "pb-28 md:pb-10" : "pb-10"}`}>
        <div className="mx-auto flex max-w-6xl flex-col gap-8 px-5 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="site-display text-3xl font-medium tracking-tight">{b.name}</p>
            {s.tagline && <p className="mt-2 max-w-md text-sm text-white/60">{s.tagline}</p>}
          </div>
          <nav aria-label="Footer" className="flex flex-wrap gap-x-7 gap-y-2 text-sm text-white/75">
            {hasMenu && <a href="#menu" className="hover:text-white">Menu</a>}
            {s.gallery.length > 0 && <a href="#gallery" className="hover:text-white">Photos</a>}
            {s.tableBooking && <a href="#book" className="hover:text-white">Book a table</a>}
            <a href="#contact" className="hover:text-white">Contact</a>
          </nav>
        </div>
        <div className="mx-auto mt-10 max-w-6xl px-5"><p className="border-t border-white/10 pt-6 text-xs text-white/50">
          © {year} {b.name} · Website by{" "}
          <a href="https://www.aadant28.in" className="font-semibold text-white/75 hover:text-white">AADANT28</a>
        </p></div>
      </footer>

      {(tel || s.tableBooking || ordering) && (
        <div className="fixed inset-x-0 bottom-0 z-30 flex gap-2 border-t border-slate-200 bg-white/95 px-3 pt-3 backdrop-blur md:hidden" style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}>
          {tel && <a href={tel} className={`${btn} flex-1 border border-slate-300 !px-4 text-slate-900`}><Phone className="h-4 w-4" aria-hidden="true" /> Call</a>}
          {ordering && <a href="#menu" className={`${s.tableBooking ? `${btn} border border-slate-300 text-slate-900` : primary} flex-1 !px-4`}>Order</a>}
          {s.tableBooking && <a href="#book" className={`${primary} ${ordering ? "flex-[1.4]" : "flex-[2]"} !px-4`}>Book a table</a>}
        </div>
      )}
    </main>
  );
}
