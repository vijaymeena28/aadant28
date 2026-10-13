import { publicFontVars } from "@/lib/fonts";
import { LandingHeader } from "@/components/landing/LandingHeader";
import { SiteFooter } from "@/components/landing/SiteFooter";

// About / Contact / Pricing / Policy pages ka common layout
export function PublicPage({
  title,
  intro,
  updated,
  banner,
  children,
}: {
  title: string;
  intro?: string;
  updated?: string;
  // Header ke neeche patti (event offer)
  banner?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className={`${publicFontVars} font-[family-name:var(--font-body)] bg-white text-[#0B2545] min-h-screen flex flex-col`}>
      <LandingHeader />
      {banner}
      <section className="bg-[#E8F3FE] border-b border-[#D5E7FB]">
        <div className="mx-auto max-w-3xl px-4 sm:px-6 py-12 sm:py-16">
          <h1 className="font-[family-name:var(--font-display)] font-extrabold tracking-tight text-4xl sm:text-5xl">{title}</h1>
          {intro && <p className="mt-4 text-lg text-[#5B6B82] leading-relaxed">{intro}</p>}
          {updated && <p className="mt-4 text-sm text-[#5B6B82]">Last updated: {updated}</p>}
        </div>
      </section>
      <main className="flex-1">
        <div className="mx-auto max-w-3xl px-4 sm:px-6 py-12 legal-prose">{children}</div>
      </main>
      <SiteFooter />
    </div>
  );
}
