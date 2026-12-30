import { BedDouble, CircleDot, Dumbbell, ExternalLink, UtensilsCrossed } from "lucide-react";
import { DEMO_APPS } from "@/lib/team-roles";

const ICON = { RESTAURANT: UtensilsCrossed, HOTEL: BedDouble, BILLIARD: CircleDot, GYM: Dumbbell } as const;

// 4 demo card — "Open demo" nayi tab mein kholta hai, password nahi lagta (Team page aur Sales panel dono pe).
// Form POST isliye ki popup blocker na roke aur ticket sirf button dabane pe bane.
export function DemoCards() {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {DEMO_APPS.map((a) => {
        const Icon = ICON[a.product];
        return (
          <form key={a.product} method="post" action="/api/team/demo" target="_blank" className="flex flex-col rounded-2xl border border-[#D5E7FB] bg-white p-5">
            <input type="hidden" name="product" value={a.product} />
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#E8F3FE] text-[#1E6FD9]">
              <Icon className="h-5 w-5" aria-hidden="true" />
            </span>
            <h3 className="mt-3 text-lg font-bold text-[#0B2545]">{a.label}</h3>
            <p className="mt-1 mb-4 flex-1 text-sm text-gray-500">{a.about}</p>
            <button type="submit" className="inline-flex h-11 items-center justify-center gap-1.5 rounded-lg bg-[#1E6FD9] text-sm font-semibold text-white hover:bg-[#1558B0]">
              Open demo <ExternalLink className="h-4 w-4" aria-hidden="true" />
              <span className="sr-only">of {a.label} in a new tab</span>
            </button>
          </form>
        );
      })}
    </div>
  );
}

export const DEMO_NOTE =
  "These demo accounts have sample data only and the whole team shares them, so others see what you add. Payments, WhatsApp, email, staff logins, publishing a website and deleting the account are turned off.";
