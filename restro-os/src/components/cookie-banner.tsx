"use client";

// DPDP — Meta Pixel se pehle visitor se ijaazat. Sirf wahi pages jahan Pixel chalta hai (components/meta-pixel decide karta hai).
// Dono button barabar — "No thanks" bhi utna hi aasaan. Privacy Policy root domain pe (saada <a>, basePath nahi)
export function CookieBanner({ onChoose }: { onChoose: (v: "yes" | "no") => void }) {
  return (
    <div role="region" aria-label="Cookie choice" className="fixed inset-x-0 bottom-0 z-[60] p-3 sm:p-4 pointer-events-none">
      <div className="pointer-events-auto mx-auto max-w-3xl bg-white border border-[#D5E7FB] shadow-lg rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center gap-3 text-sm text-gray-700">
        <p className="flex-1">
          We use cookies to see which ads bring visitors to AADANT28 (Meta Pixel).{" "}
          <a href="/privacy#cookies" className="text-[#1E6FD9] underline">
            Privacy Policy
          </a>
        </p>
        <div className="flex gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onChoose("no")}
            className="flex-1 sm:flex-none px-4 py-2 rounded-lg border border-gray-300 font-semibold hover:bg-gray-50"
          >
            No thanks
          </button>
          <button
            type="button"
            onClick={() => onChoose("yes")}
            className="flex-1 sm:flex-none px-4 py-2 rounded-lg bg-[#1E6FD9] hover:bg-[#1558B0] text-white font-semibold"
          >
            Accept
          </button>
        </div>
      </div>
    </div>
  );
}
