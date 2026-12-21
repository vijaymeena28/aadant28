import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BedDouble, Clock, Mail, MapPin, MessageCircle, Phone, Users } from "lucide-react";
import { getPublicSite, type PublicSite } from "@/lib/hotel/site";
import { SITE_NAME_RE } from "@/lib/hotel/site-rules";

// Hotel ki apni website — aadant28.in/hotel/site/<name>. Bina login. Data 5 minute cache (lib/hotel/site.ts).
// "Book now" wahi booking request form kholta hai jo reception ke QR se khulta hai (/hotel/b/<token>).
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
    // Abhi sirf test hotel pe (preview) — Google mein na aaye. Sabke liye kholte waqt yahan index chalu karna
    robots: { index: false, follow: false },
    openGraph: { title: s.hotel.name, description, type: "website", images: s.coverUrl ? [s.coverUrl] : undefined },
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
  const btn = "inline-flex items-center justify-center gap-2 rounded-full px-6 py-3 text-sm font-semibold transition";
  const primary = `${btn} bg-[#1E6FD9] text-white hover:bg-[#1558B0]`;

  return (
    <main className="min-h-screen bg-white text-slate-900">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd(s)).replace(/</g, "\\u003c") }} />

      <header className="sticky top-0 z-30 border-b border-slate-200/70 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
          <a href="#top" className="flex min-w-0 items-center gap-2.5">
            {h.logo && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={h.logo} alt="" className="h-9 w-9 shrink-0 rounded-full object-cover" />
            )}
            <span className="truncate text-base font-bold tracking-tight">{h.name}</span>
          </a>
          <nav aria-label="Sections" className="hidden items-center gap-6 text-sm font-medium text-slate-600 md:flex">
            {s.roomTypes.length > 0 && <a href="#rooms" className="hover:text-slate-900">Rooms</a>}
            {s.gallery.length > 0 && <a href="#gallery" className="hover:text-slate-900">Photos</a>}
            <a href="#contact" className="hover:text-slate-900">Contact</a>
          </nav>
          {book ? (
            <Link href={book} className={`${primary} !px-5 !py-2.5`}>Book now</Link>
          ) : tel ? (
            <a href={tel} className={`${primary} !px-5 !py-2.5`}><Phone className="h-4 w-4" aria-hidden="true" /> Call</a>
          ) : null}
        </div>
      </header>

      <section id="top" className="relative isolate overflow-hidden bg-[#0B2545] text-white">
        {s.coverUrl && (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={s.coverUrl} alt={`${h.name}`} fetchPriority="high" className="absolute inset-0 -z-20 h-full w-full object-cover" />
            <div className="absolute inset-0 -z-10 bg-gradient-to-t from-[#07182E]/90 via-[#07182E]/45 to-[#07182E]/20" aria-hidden="true" />
          </>
        )}
        <div className={`mx-auto flex max-w-6xl flex-col justify-end px-4 ${s.coverUrl ? "min-h-[26rem] pb-12 pt-32 md:min-h-[34rem] md:pb-16" : "py-20 md:py-28"}`}>
          {h.city && (
            <p className="mb-3 inline-flex items-center gap-1.5 text-sm font-medium text-white/85">
              <MapPin className="h-4 w-4" aria-hidden="true" /> {h.city}
            </p>
          )}
          <h1 className="max-w-3xl text-4xl font-bold leading-tight tracking-tight md:text-6xl">{h.name}</h1>
          {s.tagline && <p className="mt-4 max-w-2xl text-lg text-white/90 md:text-xl">{s.tagline}</p>}
          <div className="mt-7 flex flex-wrap gap-3">
            {book && <Link href={book} className={primary}>Book now</Link>}
            {tel && <a href={tel} className={`${btn} bg-white text-slate-900 hover:bg-slate-100`}><Phone className="h-4 w-4" aria-hidden="true" /> Call the hotel</a>}
            {wa && <a href={wa} target="_blank" rel="noopener noreferrer" className={`${btn} border border-white/60 text-white hover:bg-white/10`}><MessageCircle className="h-4 w-4" aria-hidden="true" /> WhatsApp</a>}
          </div>
        </div>
      </section>

      <section aria-label="At a glance" className="border-b border-slate-200 bg-slate-50">
        <dl className="mx-auto grid max-w-6xl grid-cols-2 gap-x-6 gap-y-4 px-4 py-5 text-sm md:grid-cols-4">
          <div>
            <dt className="text-slate-500">Check-in</dt>
            <dd className="font-semibold">{clock(h.checkInTime)}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Check-out</dt>
            <dd className="font-semibold">{clock(h.checkOutTime)}</dd>
          </div>
          {from != null && (
            <div>
              <dt className="text-slate-500">Rooms from</dt>
              <dd className="font-semibold">{inr(from)} a night</dd>
            </div>
          )}
          {h.phone && (
            <div>
              <dt className="text-slate-500">Reception</dt>
              <dd className="font-semibold">{h.phone}</dd>
            </div>
          )}
        </dl>
      </section>

      {about.length > 0 && (
        <section className="mx-auto max-w-6xl px-4 py-14 md:py-20">
          <div className="grid gap-6 md:grid-cols-[1fr_2fr] md:gap-12">
            <h2 className="text-2xl font-bold tracking-tight md:text-3xl">About {h.name}</h2>
            <div className="space-y-4 text-base leading-relaxed text-slate-700">
              {about.map((p, i) => <p key={i}>{p}</p>)}
            </div>
          </div>
        </section>
      )}

      {s.roomTypes.length > 0 && (
        <section id="rooms" className="scroll-mt-20 bg-slate-50 py-14 md:py-20">
          <div className="mx-auto max-w-6xl px-4">
            <h2 className="text-2xl font-bold tracking-tight md:text-3xl">Rooms</h2>
            <p className="mt-2 text-sm text-slate-600">Rates are for one night. Taxes are extra where they apply.</p>
            <ul className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {s.roomTypes.map((t) => (
                <li key={t.id} className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white">
                  {t.photos[0] ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={t.photos[0]} alt={t.name} loading="lazy" className="h-52 w-full object-cover" />
                  ) : (
                    <div className="flex h-52 w-full items-center justify-center bg-gradient-to-br from-[#E8F1FC] to-[#D6E6FA] text-[#1E6FD9]" aria-hidden="true">
                      <BedDouble className="h-10 w-10" />
                    </div>
                  )}
                  <div className="flex flex-1 flex-col p-5">
                    <h3 className="text-lg font-bold">{t.name}</h3>
                    <p className="mt-1 inline-flex items-center gap-1.5 text-sm text-slate-600">
                      <Users className="h-4 w-4" aria-hidden="true" />
                      Up to {t.maxAdults} adult{t.maxAdults === 1 ? "" : "s"}
                      {t.maxChildren > 0 ? `, ${t.maxChildren} child${t.maxChildren === 1 ? "" : "ren"}` : ""}
                    </p>
                    {t.description && <p className="mt-3 text-sm leading-relaxed text-slate-700">{t.description}</p>}
                    {t.amenities.length > 0 && (
                      <ul className="mt-3 flex flex-wrap gap-1.5">
                        {t.amenities.slice(0, 8).map((a) => (
                          <li key={a} className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">{a}</li>
                        ))}
                      </ul>
                    )}
                    <div className="mt-auto flex items-end justify-between gap-3 pt-5">
                      <p>
                        <span className="text-2xl font-bold">{inr(t.rate)}</span>
                        <span className="text-sm text-slate-500"> / night</span>
                      </p>
                      {book && <Link href={book} className="rounded-full bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-700">Book</Link>}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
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
                  <img src={p.url} alt={p.caption || `${h.name} photo`} loading="lazy" className="aspect-[4/3] w-full object-cover" />
                  {p.caption && <figcaption className="px-3 py-2 text-xs text-slate-600">{p.caption}</figcaption>}
                </figure>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section id="contact" className="scroll-mt-20 bg-[#0B2545] py-14 text-white md:py-20">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 md:grid-cols-2">
          <div>
            <h2 className="text-2xl font-bold tracking-tight md:text-3xl">Find us</h2>
            <ul className="mt-6 space-y-4 text-sm text-white/90">
              {place && (
                <li className="flex gap-3"><MapPin className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" /><span>{place}</span></li>
              )}
              {h.phone && tel && (
                <li className="flex gap-3"><Phone className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" /><a href={tel} className="underline-offset-4 hover:underline">{h.phone}</a></li>
              )}
              {h.email && (
                <li className="flex gap-3"><Mail className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" /><a href={`mailto:${h.email}`} className="break-all underline-offset-4 hover:underline">{h.email}</a></li>
              )}
              <li className="flex gap-3"><Clock className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" /><span>Check-in {clock(h.checkInTime)} · Check-out {clock(h.checkOutTime)}</span></li>
            </ul>
            <div className="mt-6 flex flex-wrap gap-3 text-sm font-semibold">
              {map && <a href={map} target="_blank" rel="noopener noreferrer" className={`${btn} bg-white text-slate-900 hover:bg-slate-100`}><MapPin className="h-4 w-4" aria-hidden="true" /> Open in Google Maps</a>}
              {safeUrl(h.instagram) && <a href={safeUrl(h.instagram)!} target="_blank" rel="noopener noreferrer" className={`${btn} border border-white/50 hover:bg-white/10`}>Instagram</a>}
              {safeUrl(h.facebook) && <a href={safeUrl(h.facebook)!} target="_blank" rel="noopener noreferrer" className={`${btn} border border-white/50 hover:bg-white/10`}>Facebook</a>}
            </div>
          </div>
          <div className="rounded-2xl bg-white/10 p-6 md:p-8">
            <h2 className="text-xl font-bold">Book your stay</h2>
            <p className="mt-2 text-sm leading-relaxed text-white/85">
              {book
                ? "Choose your dates and room, and send a booking request. The hotel confirms it, and you get a page to follow your booking."
                : "Call or message the hotel to book your room."}
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              {book && <Link href={book} className={primary}>Book now</Link>}
              {wa && <a href={wa} target="_blank" rel="noopener noreferrer" className={`${btn} border border-white/60 hover:bg-white/10`}><MessageCircle className="h-4 w-4" aria-hidden="true" /> WhatsApp</a>}
              {!book && tel && <a href={tel} className={`${btn} bg-white text-slate-900 hover:bg-slate-100`}><Phone className="h-4 w-4" aria-hidden="true" /> Call the hotel</a>}
            </div>
          </div>
        </div>
      </section>

      {/* Phone pe neeche chipki "Book now" patti ke liye jagah */}
      <footer className="bg-[#07182E] px-4 pb-24 pt-6 text-center text-xs text-white/60 md:pb-6">
        © {new Date().getFullYear()} {h.name} · Website by{" "}
        <a href="https://www.aadant28.in/hotel-software" className="font-semibold text-white/80 hover:text-white">AADANT28</a>
      </footer>

      {(book || tel) && (
        <div className="fixed inset-x-0 bottom-0 z-30 flex gap-2 border-t border-slate-200 bg-white p-3 md:hidden">
          {tel && <a href={tel} className={`${btn} flex-1 border border-slate-300 text-slate-900`}><Phone className="h-4 w-4" aria-hidden="true" /> Call</a>}
          {book && <Link href={book} className={`${primary} flex-[2]`}>Book now</Link>}
        </div>
      )}
    </main>
  );
}
