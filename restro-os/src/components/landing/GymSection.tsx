import {
  ArrowRight, BarChart3, CalendarDays, Dumbbell, FileUp, HeartPulse, Languages, MessageCircle, QrCode, ScanLine, Star,
  Trophy, UserPlus, Users, Wallet, type LucideIcon,
} from "lucide-react";
import { PlanCards } from "@/components/landing/PlansGrid";
import type { PlanCard } from "@/lib/plans";
import type { TutorialVideo } from "@/lib/tutorial-videos";
import { TutorialVideos } from "@/components/landing/TutorialVideos";

// Landing ka Gym tab / gym-software page — gym-os (aadant28.in/gym) ke features.
// Sirf wahi likho jo app mein abhi chal raha hai. Links <a> se — gym alag app hai.
// Palette: navy #0F2E57 · ink #0B2545 · slate #5B6B82 · blue #1E6FD9 · sky #E8F3FE · ice #F6FAFF

const steps = [
  { icon: FileUp, title: "Bring your old data", text: "Export members from your old software to Excel / CSV and upload. We match the columns and check every row before importing." },
  { icon: UserPlus, title: "Add plans & members", text: "Monthly, quarterly, yearly or PT plans. New member with photo, plan and payment in one screen." },
  { icon: QrCode, title: "Stick the counter QR", text: "Members scan, see days left, renew and pay by UPI, give a review and follow you on Instagram." },
  { icon: Wallet, title: "Never miss a renewal", text: "Renewals, dues, birthdays and members about to quit — every list has a one-tap WhatsApp button." },
];

const features: { icon: LucideIcon; title: string; text: string; points: string[] }[] = [
  {
    icon: Users, title: "Members & plans",
    text: "Everything about a member on one page.",
    points: ["Photo, DOB, emergency contact, medical notes", "Plans with admission fee, discount, part payment", "Freeze a plan — days are added back on unfreeze", "Member ID card with QR"],
  },
  {
    icon: Wallet, title: "Billing & dues",
    text: "Cash, UPI, card or bank — with a receipt every time.",
    points: ["Pending dues list with WhatsApp reminder", "Members pay by UPI from their phone, you confirm", "Printable receipts and GST number on bill", "Shop: sell protein, shakers, t-shirts with stock"],
  },
  {
    icon: QrCode, title: "Counter QR & member page",
    text: "No app to download. One QR on the counter.",
    points: ["Days left for renewal, plan dates, PT sessions left", "Renew and pay by UPI from the QR", "4–5★ reviews go to Google, 1–3★ only to you", "Instagram, Facebook, YouTube, WhatsApp buttons"],
  },
  {
    icon: ScanLine, title: "Attendance without a machine",
    text: "Gate QR check-in, or by member number at the desk.",
    points: ["Expired members see “please renew” at the gate", "Peak hours chart — when your gym is busiest", "Monthly visit calendar on the member page"],
  },
  {
    icon: HeartPulse, title: "Members about to quit",
    text: "A regular who hasn't come for a week shows up in the “at risk” list.",
    points: ["One-tap WhatsApp: “Sab theek? Kal milte hain 💪”", "Expired-not-renewed list for the last 30 days", "Renewal offer sent with the reminder"],
  },
  {
    icon: Dumbbell, title: "Workout, diet & progress",
    text: "Trainers give charts from ready templates.",
    points: ["Workout and diet templates — assign to many members", "Weight, body fat and measurements with a graph", "Before / after photos", "PT session tracking per trainer"],
  },
  {
    icon: CalendarDays, title: "Classes & batches",
    text: "Zumba, Yoga, CrossFit with limited seats.",
    points: ["Members book a slot from their page", "See who is coming to each batch"],
  },
  {
    icon: Trophy, title: "Leaderboard & challenges",
    text: "Keep members coming back.",
    points: ["Most visits and weight loss leaderboards", "30-day challenges with a prize", "Referral leaderboard and invite link"],
  },
  {
    icon: MessageCircle, title: "Inquiries & follow-ups",
    text: "Every walk-in, call and online lead in one place.",
    points: ["Hot / warm / cold status and follow-up date", "Online join page with free-trial booking", "Conversion report: how many joined"],
  },
  {
    icon: BarChart3, title: "Reports",
    text: "Know your numbers.",
    points: ["Collection, expenses and profit", "Plan-wise and trainer PT income", "Excel export of payments, expenses and members", "Day's summary on your phone at 10 PM"],
  },
  {
    icon: Languages, title: "Hindi or English, multi-branch",
    text: "Simple, mobile-first dashboard.",
    points: ["Hindi / English switch per user", "Staff roles: reception, trainer, manager", "Many branches on one login"],
  },
  {
    icon: Star, title: "Your gym, your brand",
    text: "Your logo on the counter QR, member page and receipts.",
    points: ["Printable QR posters", "Separate plan from restaurant / hotel — same login"],
  },
];

export function GymSection({ plans, videos = [] }: { plans: PlanCard[]; videos?: TutorialVideo[] }) {
  return (
    <div className="bg-white">
      <section className="bg-[#0F2E57] text-white">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 py-14 sm:py-20 text-center">
          <p className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-sm font-semibold"><Dumbbell size={16} />Gym software</p>
          <h1 className="mt-4 font-[family-name:var(--font-display)] text-3xl sm:text-5xl font-extrabold leading-tight">
            Run your gym from your phone.<br className="hidden sm:block" /> Never miss a renewal again.
          </h1>
          <p className="mt-4 text-base sm:text-lg text-white/80 max-w-2xl mx-auto">
            Members, plans, dues, attendance, WhatsApp reminders and a counter QR where members renew and pay by UPI themselves. Switch from your old software in an hour with Excel import.
          </p>
          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <a href="/gym/register" className="inline-flex items-center gap-2 rounded-xl bg-[#1E6FD9] hover:bg-[#1558B0] px-6 py-3 font-semibold">Register your gym <ArrowRight size={18} /></a>
            <a href="/gym/login" className="inline-flex items-center gap-2 rounded-xl bg-white/10 hover:bg-white/20 px-6 py-3 font-semibold">Log in</a>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 sm:px-6 py-14">
        <h2 className="font-[family-name:var(--font-display)] text-2xl sm:text-3xl font-bold text-center">Start in 4 steps</h2>
        <div className="mt-8 grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {steps.map((s, i) => (
            <div key={s.title} className="rounded-2xl border border-[#DCE9F7] bg-[#F6FAFF] p-5">
              <span className="w-10 h-10 rounded-xl bg-[#1E6FD9] text-white flex items-center justify-center"><s.icon size={20} /></span>
              <p className="mt-3 text-xs font-bold text-[#1E6FD9]">STEP {i + 1}</p>
              <h3 className="font-bold text-lg">{s.title}</h3>
              <p className="text-sm text-[#5B6B82] mt-1">{s.text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Training videos — admin panel se */}
      <TutorialVideos videos={videos} what="gym" />

      <section id="features" className="bg-[#F6FAFF] border-y border-[#DCE9F7]">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 py-14">
          <h2 className="font-[family-name:var(--font-display)] text-2xl sm:text-3xl font-bold text-center">Everything other gym software has — and more</h2>
          <div className="mt-8 grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {features.map((f) => (
              <div key={f.title} className="rounded-2xl border border-[#DCE9F7] bg-white p-5">
                <span className="w-10 h-10 rounded-xl bg-[#E8F3FE] text-[#1558B0] flex items-center justify-center"><f.icon size={20} /></span>
                <h3 className="mt-3 font-bold text-lg">{f.title}</h3>
                <p className="text-sm text-[#5B6B82] mt-1">{f.text}</p>
                <ul className="mt-3 space-y-1.5 text-sm">
                  {f.points.map((p) => <li key={p} className="flex gap-2"><span className="text-[#1E6FD9]">✓</span><span>{p}</span></li>)}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </section>

      {plans.length > 0 && (
        <section id="pricing" className="mx-auto max-w-6xl px-4 sm:px-6 py-14">
          <h2 className="font-[family-name:var(--font-display)] text-2xl sm:text-3xl font-bold text-center">Gym plans</h2>
          <p className="text-center text-[#5B6B82] mt-2">All features included. Separate from restaurant / hotel plans — same login.</p>
          <div className="mt-8">
            <PlanCards
              plans={plans}
              cta={(plan) => (
                <a
                  href="/gym/register"
                  className={`flex items-center justify-center gap-2 w-full px-6 py-3.5 font-semibold rounded-xl transition ${
                    plan.yearly ? "bg-white text-[#0F2E57] hover:bg-[#E8F3FE]" : "bg-[#1E6FD9] text-white hover:bg-[#1558B0]"
                  }`}
                >
                  Get started with {plan.displayName} <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </a>
              )}
            />
          </div>
        </section>
      )}
    </div>
  );
}
