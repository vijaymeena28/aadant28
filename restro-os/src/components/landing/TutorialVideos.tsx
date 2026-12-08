import { TutorialPlayer } from "@/components/tutorial-player";
import type { TutorialVideo } from "@/lib/tutorial-videos";

// Landing page — "See it in action": us business ki training videos (admin panel se badalti hain). Khaali list = section nahi.
export function TutorialVideos({ videos, what }: { videos: TutorialVideo[]; what: string }) {
  if (!videos.length) return null;
  return (
    <section aria-label="Videos" className="mx-auto max-w-6xl px-4 sm:px-6 py-16 sm:py-20">
      <h2 className="font-[family-name:var(--font-display)] font-bold text-3xl sm:text-4xl tracking-tight text-center">See it in action</h2>
      <p className="mt-3 text-[#5B6B82] text-center">Watch the {what} app being used, step by step (in Hindi).</p>
      <div className={`mt-10 grid gap-6 ${videos.length > 1 ? "md:grid-cols-2" : "max-w-3xl mx-auto"}`}>
        {videos.map((v, i) => (
          <figure key={i} className="rounded-2xl border border-[#E3EDF7] bg-white p-3">
            <TutorialPlayer id={v.id} title={v.title} />
            <figcaption className="mt-3 px-1 font-semibold text-[#0B2545]">{v.title}</figcaption>
          </figure>
        ))}
      </div>
    </section>
  );
}
