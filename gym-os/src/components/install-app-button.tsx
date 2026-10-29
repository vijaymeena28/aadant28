"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { Download, MoreVertical, Share, SquarePlus, X } from "lucide-react";

// "Download app" — AADANT28 ko phone pe app ki tarah install karo (PWA).
// Android/Chrome: browser ka install popup seedha. iPhone: Safari mein "Add to Home Screen" ke steps.
// App ke andar khula ho (pehle se installed) toh button nahi dikhta.

type InstallPromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

// Chrome ye event page load pe ek hi baar bhejta hai — button banne se pehle bhi aa sakta hai, isliye yahin pakdo
let deferred: InstallPromptEvent | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());
if (typeof window !== "undefined") {
  // preventDefault nahi — Chrome ka apna "Install" suggestion bhi aata rahe
  window.addEventListener("beforeinstallprompt", (e) => {
    deferred = e as InstallPromptEvent;
    notify();
  });
  window.addEventListener("appinstalled", () => {
    deferred = null;
    notify();
  });
}
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

function isStandalone() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function isIOS() {
  const ua = navigator.userAgent;
  return /iphone|ipad|ipod/i.test(ua) || (ua.includes("Macintosh") && navigator.maxTouchPoints > 1);
}

export function InstallAppButton({ variant = "light" }: { variant?: "light" | "dark" | "card" | "compact" }) {
  const prompt = useSyncExternalStore(subscribe, () => deferred, () => null);
  const [ready, setReady] = useState(false);
  const [installed, setInstalled] = useState(false);
  const [ios, setIos] = useState(false);
  const [help, setHelp] = useState(false);

  useEffect(() => {
    setInstalled(isStandalone());
    setIos(isIOS());
    setReady(true);
  }, []);

  if (!ready || installed) return null;

  const onClick = async () => {
    if (prompt) {
      await prompt.prompt();
      const choice = await prompt.userChoice.catch(() => null);
      if (choice?.outcome === "accepted") {
        deferred = null;
        notify();
      }
      return;
    }
    setHelp(true);
  };

  const cls =
    variant === "compact"
      ? "shrink-0 flex items-center gap-1.5 h-8 px-3 text-xs font-semibold rounded-lg bg-[#1E6FD9] text-white hover:bg-[#1558B0] transition"
      : variant === "card"
      ? "w-full flex items-center justify-center gap-2 h-10 text-sm font-semibold rounded-lg bg-white text-[#0F2E57] hover:bg-[#E8F3FE] transition"
      : variant === "dark"
      ? "w-full flex items-center gap-2 px-3 py-2 text-sm rounded-lg bg-white/10 text-white hover:bg-white/15 transition"
      : "w-full flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-lg border border-[#CFE3F9] bg-white text-[#1558B0] hover:border-[#1E6FD9] transition";

  return (
    <>
      <button type="button" onClick={onClick} className={cls}>
        <Download className="w-4 h-4" aria-hidden="true" /> {variant === "compact" ? "Download" : "Download app"}
      </button>

      {help && (
        <div className="fixed inset-0 z-[100] bg-black/50 flex items-end sm:items-center justify-center sm:p-4" onClick={() => setHelp(false)}>
          <div
            role="dialog"
            aria-modal="true"
            className="bg-white text-[#0B2545] w-full sm:max-w-sm rounded-t-2xl sm:rounded-2xl p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-bold text-lg">Install AADANT28</h2>
              <button onClick={() => setHelp(false)} aria-label="Close" className="w-9 h-9 -mr-2 flex items-center justify-center text-gray-400">
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-sm text-gray-600 mb-4">
              Add AADANT28 to your home screen. It opens full screen like an app and works exactly like the website.
            </p>
            {ios ? (
              <ol className="space-y-3 text-sm">
                <li className="flex items-start gap-3">
                  <span className="w-6 h-6 rounded-full bg-[#E8F3FE] text-[#1558B0] text-xs font-bold flex items-center justify-center shrink-0">1</span>
                  <span>
                    Open this page in <b>Safari</b> and tap the <b>Share</b> button <Share className="w-4 h-4 text-[#1E6FD9]" aria-label="Share" /> at the bottom.
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="w-6 h-6 rounded-full bg-[#E8F3FE] text-[#1558B0] text-xs font-bold flex items-center justify-center shrink-0">2</span>
                  <span>
                    Scroll and tap <b>Add to Home Screen</b> <SquarePlus className="w-4 h-4 text-[#1E6FD9]" aria-label="Add" />, then <b>Add</b>.
                  </span>
                </li>
              </ol>
            ) : (
              <ol className="space-y-3 text-sm">
                <li className="flex items-start gap-3">
                  <span className="w-6 h-6 rounded-full bg-[#E8F3FE] text-[#1558B0] text-xs font-bold flex items-center justify-center shrink-0">1</span>
                  <span>
                    Open this page in <b>Google Chrome</b> and tap the menu <MoreVertical className="w-4 h-4 text-[#1E6FD9]" aria-label="Menu" /> at the top right.
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="w-6 h-6 rounded-full bg-[#E8F3FE] text-[#1558B0] text-xs font-bold flex items-center justify-center shrink-0">2</span>
                  <span>
                    Tap <b>Install app</b> (or <b>Add to Home screen</b>), then <b>Install</b>.
                  </span>
                </li>
              </ol>
            )}
            <button onClick={() => setHelp(false)} className="mt-5 w-full h-11 rounded-lg bg-[#1E6FD9] text-white font-semibold">
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
}
