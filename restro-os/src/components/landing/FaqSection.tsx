import { faqJsonLd, type Faq } from "@/lib/site";

// Sawaal-jawab — page pe dikhte hain + Google ke liye FAQPage JSON-LD (dono mein same text)
export function FaqSection({ faqs, title = "Frequently asked questions" }: { faqs: Faq[]; title?: string }) {
  return (
    <section id="faq" className="mx-auto max-w-3xl px-4 sm:px-6 py-16 sm:py-20 scroll-mt-24">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd(faqs)) }} />
      <h2 className="font-[family-name:var(--font-display)] font-bold text-3xl sm:text-4xl tracking-tight text-center">{title}</h2>
      <div className="mt-10 space-y-3">
        {faqs.map((f) => (
          <details key={f.q} className="group rounded-2xl border border-[#E3EDF7] bg-white px-5 py-4 open:border-[#CFE3F9]">
            <summary className="cursor-pointer list-none flex items-start justify-between gap-4 font-semibold text-[#0B2545]">
              {f.q}
              <span aria-hidden className="shrink-0 text-[#1E6FD9] text-xl leading-none transition group-open:rotate-45">+</span>
            </summary>
            <p className="mt-3 text-[#5B6B82] leading-relaxed">{f.a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
