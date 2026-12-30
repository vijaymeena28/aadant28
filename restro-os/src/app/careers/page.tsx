import type { Metadata } from "next";
import { Briefcase, Clock, IndianRupee, MapPin } from "lucide-react";
import { PublicPage } from "@/components/landing/PublicPage";
import { db } from "@/lib/db";
import { BUSINESS } from "@/lib/business";
import { jobPlace, jobTypeLabel } from "@/lib/careers";
import { ApplyForm } from "./apply-form";

export const metadata: Metadata = {
  title: "Careers at AADANT28 — Jobs and Open Vacancies",
  description: "Work with AADANT28, the team behind software for restaurants, hotels, gyms and snooker clubs. See the open vacancies and apply online.",
  alternates: { canonical: "/careers" },
};
// Admin vacancy khole / band kare toh 1 minute mein yahan dikhe
export const revalidate = 60;

export default async function CareersPage() {
  // Database na mile toh bhi page khule (khaali list + form)
  const jobs = await db.jobOpening
    .findMany({
      where: { isOpen: true },
      orderBy: { createdAt: "desc" },
      select: { id: true, title: true, jobType: true, workMode: true, city: true, salary: true, description: true },
    })
    .catch((error) => {
      console.error("Careers load failed:", error);
      return [];
    });

  return (
    <PublicPage title="Careers" intro="We build simple software for restaurants, hotels, gyms and snooker clubs. If you like making things that small businesses use every day, work with us.">
      <div className="not-prose">
        <h2 className="font-[family-name:var(--font-display)] text-2xl font-extrabold text-[#0B2545]">Open vacancies</h2>
        {jobs.length === 0 ? (
          <p className="mt-4 rounded-2xl border border-[#E3EDF7] bg-[#F6FAFF] p-6 text-[#5B6B82]">
            There is no open vacancy right now. You can still send your details with the form below, and we will contact you when a role fits.
          </p>
        ) : (
          <ul className="mt-4 grid gap-4">
            {jobs.map((j) => (
              <li key={j.id} className="rounded-2xl border border-[#E3EDF7] p-5 sm:p-6">
                <h3 className="text-xl font-bold text-[#0B2545]">{j.title}</h3>
                <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1.5 text-sm text-[#5B6B82]">
                  {jobPlace(j) && (
                    <li className="inline-flex items-center gap-1.5">
                      <MapPin size={15} aria-hidden="true" /> {jobPlace(j)}
                    </li>
                  )}
                  <li className="inline-flex items-center gap-1.5">
                    <Clock size={15} aria-hidden="true" /> {jobTypeLabel(j.jobType)}
                  </li>
                  {j.salary && (
                    <li className="inline-flex items-center gap-1.5">
                      <IndianRupee size={15} aria-hidden="true" /> {j.salary}
                    </li>
                  )}
                </ul>
                <p className="mt-3 whitespace-pre-wrap break-words text-[15px] leading-relaxed text-[#33455E]">{j.description}</p>
                <a
                  href={`?job=${j.id}#apply`}
                  className="mt-4 inline-flex h-11 items-center gap-2 rounded-xl bg-[#1E6FD9] px-5 text-sm font-semibold text-white no-underline hover:bg-[#1558B0]"
                >
                  <Briefcase size={16} aria-hidden="true" /> Apply for this job
                </a>
              </li>
            ))}
          </ul>
        )}

        <section id="apply" className="mt-10 scroll-mt-24 rounded-2xl border border-[#D5E7FB] bg-[#F6FAFF] p-5 sm:p-6">
          <h2 className="font-[family-name:var(--font-display)] text-2xl font-extrabold text-[#0B2545]">Apply</h2>
          <p className="mb-5 mt-1 text-sm text-[#5B6B82]">
            Fill this form and we will call or email you. You can also email us at{" "}
            <a href={`mailto:${BUSINESS.email}`} className="font-semibold text-[#1E6FD9]">
              {BUSINESS.email}
            </a>
            .
          </p>
          <ApplyForm jobs={jobs.map((j) => ({ id: j.id, title: j.title }))} />
        </section>
      </div>
    </PublicPage>
  );
}
