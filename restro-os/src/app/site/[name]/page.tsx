import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Clock, Mail, MapPin, MessageCircle, Phone, UtensilsCrossed } from "lucide-react";
import { getPublicSite, type PublicSite } from "@/lib/my-site";
import { getPublicMenu } from "@/lib/menu-cache";
import { BOOK_MAX_DAYS_AHEAD, BOOK_MAX_GUESTS, BOOK_NOTE_MAX, SITE_NAME_RE } from "@/lib/my-site-rules";
import { BookForm } from "./book-form";

// Restaurant ki apni website — aadant28.in/site/<name>. Bina login. Site ka data 5 minute cache (lib/my-site.ts), menu
// wahi cache jo QR menu ka hai (owner menu badle toh turant naya). "Book a table" = request, restaurant Confirm kare tab pakki.
type Props = { params: Promise<{ name: string }> };

async function load(name: string) {
  return SITE_NAME_RE.test(name) ? getPublicSite(name) : null;
}

type Dish = { id: string; name: string; description: string | null; image: string | null; food: string; price: number; from: boolean; best: boolean; chef: boolean };

// Customer wala menu (sirf chalu category + available dish) — site ke kaam ki cheezein
async function loadMenu(s: PublicSite) {
  const cats = await getPublicMenu(s.restaurantId, s.outletId);
  return cats.map((c) => ({
    id: c.id,
    name: c.name,
    dishes: c.items.map((i): Dish => {
      const sizes = i.variants.map((v) => Number(v.price)).filter((p) => p > 0);
      return {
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
    // Abhi sirf test restaurant pe (preview) — Google mein na aaye. Sabke liye kholte waqt yahan index chalu karna
    robots: { index: false, follow: false },
    openGraph: { title: b.name, description, type: "website", siteName: b.name, url: `/site/${s.name}`, images: s.coverUrl ? [s.coverUrl] : [] },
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

// Veg / non-veg / egg ka nishaan (dabba + bindi)
function FoodMark({ food }: { food: string }) {
  const tone = food === "VEG" ? "border-green-700 text-green-700" : food === "EGG" ? "border-amber-600 text-amber-600" : "border-red-700 text-red-700";
  const text = food === "VEG" ? "Vegetarian" : food === "EGG" ? "Contains egg" : "Non-vegetarian";
  return (
    <span role="img" aria-label={text} title={text} className={`mt-1 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-[3px] border-2 ${tone}`}>
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
    </span>
  );
}

export default async function RestaurantSitePage({ params }: Props) {
  const { name } = await params;
  const s = await load(name);
  if (!s) notFound();
  const b = s.business;
  const menu = await loadMenu(s);
  const hasMenu = menu.length > 0;
  const wa = b.whatsapp ? waLink(b.whatsapp, b.name) : null;
  const tel = b.phone ? `tel:${b.phone.replace(/[^\d+]/g, "")}` : null;
  const map = safeUrl(s.mapUrl);
  const place = [b.address, b.city].filter(Boolean).join(", ");
  const about = (s.about || "").split(/\n+/).map((p) => p.trim()).filter(Boolean);
  const btn = "inline-flex items-center justify-center gap-2 rounded-full px-6 py-3 text-sm font-semibold transition";
  const primary = `${btn} bg-[#C2410C] text-white hover:bg-[#9A3412]`;
  const light = `${btn} bg-white text-slate-900 hover:bg-slate-100`;
  const ghost = `${btn} border border-white/60 text-white hover:bg-white/10`;

  return (
    <main className="min-h-screen bg-white text-slate-900">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd(s)).replace(/</g, "\\u003c") }} />

      <header className="sticky top-0 z-30 border-b border-slate-200/70 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
          <a href="#top" className="flex min-w-0 items-center gap-2.5">
            {b.logo && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={b.logo} alt="" className="h-9 w-9 shrink-0 rounded-full object-cover" />
            )}
            <span className="truncate text-base font-bold tracking-tight">{b.name}</span>
          </a>
          <nav aria-label="Sections" className="hidden items-center gap-6 text-sm font-medium text-slate-600 md:flex">
            {hasMenu && <a href="#menu" className="hover:text-slate-900">Menu</a>}
            {s.gallery.length > 0 && <a href="#gallery" className="hover:text-slate-900">Photos</a>}
            <a href="#contact" className="hover:text-slate-900">Contact</a>
          </nav>
          {s.tableBooking ? (
            <a href="#book" className={`${primary} !px-5 !py-2.5`}>Book a table</a>
          ) : tel ? (
            <a href={tel} className={`${primary} !px-5 !py-2.5`}><Phone className="h-4 w-4" aria-hidden="true" /> Call</a>
          ) : null}
        </div>
      </header>

      <section id="top" className="relative isolate overflow-hidden bg-[#2A1A12] text-white">
        {s.coverUrl && (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={s.coverUrl} alt={b.name} fetchPriority="high" className="absolute inset-0 -z-20 h-full w-full object-cover" />
            <div className="absolute inset-0 -z-10 bg-gradient-to-t from-[#1C100A]/90 via-[#1C100A]/50 to-[#1C100A]/25" aria-hidden="true" />
          </>
        )}
        <div className={`mx-auto flex max-w-6xl flex-col justify-end px-4 ${s.coverUrl ? "min-h-[26rem] pb-12 pt-32 md:min-h-[34rem] md:pb-16" : "py-20 md:py-28"}`}>
          {b.city && (
            <p className="mb-3 inline-flex items-center gap-1.5 text-sm font-medium text-white/85">
              <MapPin className="h-4 w-4" aria-hidden="true" /> {b.city}
            </p>
          )}
          <h1 className="max-w-3xl text-4xl font-bold leading-tight tracking-tight md:text-6xl">{b.name}</h1>
          {s.tagline && <p className="mt-4 max-w-2xl text-lg text-white/90 md:text-xl">{s.tagline}</p>}
          <div className="mt-7 flex flex-wrap gap-3">
            {s.tableBooking && <a href="#book" className={primary}>Book a table</a>}
            {hasMenu && <a href="#menu" className={light}><UtensilsCrossed className="h-4 w-4" aria-hidden="true" /> See the menu</a>}
            {tel && <a href={tel} className={ghost}><Phone className="h-4 w-4" aria-hidden="true" /> Call</a>}
            {wa && <a href={wa} target="_blank" rel="noopener noreferrer" className={ghost}><MessageCircle className="h-4 w-4" aria-hidden="true" /> WhatsApp</a>}
          </div>
        </div>
      </section>

      {(s.timings || b.phone || place) && (
        <section aria-label="At a glance" className="border-b border-slate-200 bg-slate-50">
          <dl className="mx-auto grid max-w-6xl gap-x-6 gap-y-4 px-4 py-5 text-sm sm:grid-cols-3">
            {s.timings && (
              <div>
                <dt className="text-slate-500">Open</dt>
                <dd className="font-semibold">{s.timings}</dd>
              </div>
            )}
            {b.phone && (
              <div>
                <dt className="text-slate-500">Phone</dt>
                <dd className="font-semibold">{b.phone}</dd>
              </div>
            )}
            {place && (
              <div>
                <dt className="text-slate-500">Address</dt>
                <dd className="font-semibold">{place}</dd>
              </div>
            )}
          </dl>
        </section>
      )}

      {about.length > 0 && (
        <section className="mx-auto max-w-6xl px-4 py-14 md:py-20">
          <div className="grid gap-6 md:grid-cols-[1fr_2fr] md:gap-12">
            <h2 className="text-2xl font-bold tracking-tight md:text-3xl">About {b.name}</h2>
            <div className="space-y-4 text-base leading-relaxed text-slate-700">
              {about.map((p, i) => <p key={i}>{p}</p>)}
            </div>
          </div>
        </section>
      )}

      {hasMenu && (
        <section id="menu" className="scroll-mt-20 bg-[#FBF7F2] py-14 md:py-20">
          <div className="mx-auto max-w-6xl px-4">
            <h2 className="text-2xl font-bold tracking-tight md:text-3xl">Menu</h2>
            <p className="mt-2 text-sm text-slate-600">Prices are for one plate. Taxes are extra where they apply.</p>
            {menu.length > 1 && (
              <nav aria-label="Menu sections" className="mt-6 flex gap-2 overflow-x-auto pb-2">
                {menu.map((c) => (
                  <a key={c.id} href={`#menu-${c.id}`} className="shrink-0 rounded-full border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:border-slate-500">
                    {c.name}
                  </a>
                ))}
              </nav>
            )}
            <div className="mt-8 space-y-10">
              {menu.map((c) => (
                <section key={c.id} id={`menu-${c.id}`} aria-labelledby={`menu-h-${c.id}`} className="scroll-mt-24">
                  <h3 id={`menu-h-${c.id}`} className="border-b border-slate-300 pb-2 text-lg font-bold">{c.name}</h3>
                  <ul className="mt-4 grid gap-x-10 gap-y-5 md:grid-cols-2">
                    {c.dishes.map((d) => (
                      <li key={d.id} className="flex gap-3">
                        <FoodMark food={d.food} />
                        <div className="min-w-0 flex-1">
                          <p className="font-semibold leading-snug">
                            {d.name}
                            {d.best && <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 align-middle text-[11px] font-semibold text-amber-900">Bestseller</span>}
                            {d.chef && <span className="ml-2 rounded-full bg-rose-100 px-2 py-0.5 align-middle text-[11px] font-semibold text-rose-900">Chef&apos;s special</span>}
                          </p>
                          {d.description && <p className="mt-0.5 line-clamp-2 text-sm leading-relaxed text-slate-600">{d.description}</p>}
                          <p className="mt-1 text-sm font-semibold text-slate-900">
                            {d.from && <span className="font-normal text-slate-500">from </span>}
                            {money(d.price, b.currency)}
                          </p>
                        </div>
                        {d.image && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={d.image} alt="" loading="lazy" className="h-20 w-20 shrink-0 rounded-xl object-cover" />
                        )}
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          </div>
        </section>
      )}

      {s.gallery.length > 0 && (
        <section id="gallery" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-14 md:py-20">
          <h2 className="text-2xl font-bold tracking-tight md:text-3xl">Photos</h2>
          <ul className="mt-8 grid grid-cols-2 gap-3 md:grid-cols-3">
            {s.gallery.map((p) => (
              <li key={p.url} className="overflow-hidden rounded-xl bg-slate-100">
                <figure>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p.url} alt={p.caption || `${b.name} photo`} loading="lazy" className="aspect-[4/3] w-full object-cover" />
                  {p.caption && <figcaption className="px-3 py-2 text-xs text-slate-600">{p.caption}</figcaption>}
                </figure>
              </li>
            ))}
          </ul>
        </section>
      )}

      {s.tableBooking && (
        <section id="book" className="scroll-mt-20 border-t border-slate-200 bg-slate-50 py-14 md:py-20">
          <div className="mx-auto grid max-w-6xl gap-8 px-4 md:grid-cols-[1fr_1.4fr] md:gap-12">
            <div>
              <h2 className="text-2xl font-bold tracking-tight md:text-3xl">Book a table</h2>
              <p className="mt-3 text-base leading-relaxed text-slate-700">
                Tell us when you are coming and how many guests. {b.name} confirms your table by call or WhatsApp.
              </p>
              {s.timings && (
                <p className="mt-4 inline-flex items-start gap-2 text-sm text-slate-700"><Clock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /> Open {s.timings}</p>
              )}
            </div>
            <BookForm site={s.name} restaurant={b.name} maxGuests={BOOK_MAX_GUESTS} maxDays={BOOK_MAX_DAYS_AHEAD} noteMax={BOOK_NOTE_MAX} />
          </div>
        </section>
      )}

      <section id="contact" className="scroll-mt-20 bg-[#2A1A12] py-14 text-white md:py-20">
        <div className="mx-auto max-w-6xl px-4">
          <h2 className="text-2xl font-bold tracking-tight md:text-3xl">Find us</h2>
          <ul className="mt-6 grid gap-4 text-sm text-white/90 sm:grid-cols-2">
            {place && (
              <li className="flex gap-3"><MapPin className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" /><span>{place}</span></li>
            )}
            {b.phone && tel && (
              <li className="flex gap-3"><Phone className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" /><a href={tel} className="underline-offset-4 hover:underline">{b.phone}</a></li>
            )}
            {s.timings && (
              <li className="flex gap-3"><Clock className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" /><span>{s.timings}</span></li>
            )}
            {b.email && (
              <li className="flex gap-3"><Mail className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" /><a href={`mailto:${b.email}`} className="break-all underline-offset-4 hover:underline">{b.email}</a></li>
            )}
          </ul>
          <div className="mt-7 flex flex-wrap gap-3">
            {map && <a href={map} target="_blank" rel="noopener noreferrer" className={light}><MapPin className="h-4 w-4" aria-hidden="true" /> Open in Google Maps</a>}
            {wa && <a href={wa} target="_blank" rel="noopener noreferrer" className={ghost}><MessageCircle className="h-4 w-4" aria-hidden="true" /> WhatsApp</a>}
            {safeUrl(b.instagram) && <a href={safeUrl(b.instagram)!} target="_blank" rel="noopener noreferrer" className={ghost}>Instagram</a>}
            {safeUrl(b.facebook) && <a href={safeUrl(b.facebook)!} target="_blank" rel="noopener noreferrer" className={ghost}>Facebook</a>}
          </div>
        </div>
      </section>

      {/* Phone pe neeche chipki patti ke liye jagah */}
      <footer className={`bg-[#1C100A] px-4 pt-6 text-center text-xs text-white/60 ${tel || s.tableBooking ? "pb-24 md:pb-6" : "pb-6"}`}>
        © {new Date().getFullYear()} {b.name} · Website by{" "}
        <a href="https://www.aadant28.in" className="font-semibold text-white/80 hover:text-white">AADANT28</a>
      </footer>

      {(tel || s.tableBooking) && (
        <div className="fixed inset-x-0 bottom-0 z-30 flex gap-2 border-t border-slate-200 bg-white p-3 md:hidden">
          {tel && <a href={tel} className={`${btn} flex-1 border border-slate-300 text-slate-900`}><Phone className="h-4 w-4" aria-hidden="true" /> Call</a>}
          {s.tableBooking && <a href="#book" className={`${primary} flex-[2]`}>Book a table</a>}
        </div>
      )}
    </main>
  );
}
