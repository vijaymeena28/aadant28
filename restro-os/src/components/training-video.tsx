"use client";

import { useEffect, useState } from "react";
import { CirclePlay, X } from "lucide-react";
import { TutorialPlayer } from "@/components/tutorial-player";
import { youTubeLink, type TutorialVideo } from "@/lib/tutorial-videos";

// "Training video" — sidebar / phone ki upar wali patti ka button + popup (page nahi badalta).
// Naya owner (register ke baad) pehli baar aaye toh popup apne aap — har device pe ek hi baar.
// Ye file charon apps mein ek jaisi hai.

const OPEN_EVENT = "aadant28:training-video";
const SEEN_KEY = "aadant28-training-seen-";

export function TrainingVideoButton({ variant, mini = false, onClick }: { variant: "sidebar" | "topbar"; mini?: boolean; onClick?: () => void }) {
  const open = () => {
    onClick?.();
    window.dispatchEvent(new Event(OPEN_EVENT));
  };
  if (variant === "topbar") {
    return (
      <button type="button" onClick={open} className="inline-flex items-center gap-1.5 h-9 px-2.5 rounded-lg bg-red-50 text-red-600 text-sm font-semibold whitespace-nowrap border border-red-200">
        <CirclePlay className="w-4 h-4 shrink-0" aria-hidden="true" />
        Training video
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={open}
      title="Training video"
      aria-label={mini ? "Training video" : undefined}
      className={`w-full flex items-center gap-2.5 h-10 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-red-600 font-semibold transition ${mini ? "justify-center" : "px-3"}`}
    >
      <CirclePlay className="w-5 h-5 shrink-0" aria-hidden="true" />
      {!mini && <span>Training video</span>}
    </button>
  );
}

// Ek baar layout mein (sidebar ke saath). apiUrl = is app ka /api/tutorials (basePath ke saath).
// welcomeUserId = naya owner ho toh uska id (pehli baar popup), warna null.
export function TrainingVideoHost({ apiUrl, welcomeUserId = null }: { apiUrl: string; welcomeUserId?: string | null }) {
  const [mode, setMode] = useState<null | "list" | "welcome">(null);
  const [videos, setVideos] = useState<TutorialVideo[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [playing, setPlaying] = useState(false);

  // Button dabaya
  useEffect(() => {
    const onOpen = () => {
      setPlaying(false);
      setMode("list");
    };
    window.addEventListener(OPEN_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_EVENT, onOpen);
  }, []);

  // Naya owner — pehli baar apne aap (thoda ruk ke, page dikh jaaye)
  useEffect(() => {
    if (!welcomeUserId) return;
    try {
      if (localStorage.getItem(SEEN_KEY + welcomeUserId)) return;
      localStorage.setItem(SEEN_KEY + welcomeUserId, "1");
    } catch {
      return;
    }
    const t = setTimeout(() => setMode((m) => m ?? "welcome"), 900);
    return () => clearTimeout(t);
  }, [welcomeUserId]);

  // Pehli baar khulne pe videos lao
  useEffect(() => {
    if (!mode || videos) return;
    let alive = true;
    fetch(apiUrl)
      .then((r) => r.json())
      .then((j) => {
        if (!alive) return;
        if (j.success) setVideos(j.data);
        else setFailed(true);
      })
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [mode, videos, apiUrl]);

  // Welcome mein video hi nahi — popup mat dikhao
  useEffect(() => {
    if (mode === "welcome" && videos && videos.length === 0) setMode(null);
  }, [mode, videos]);

  // Esc se band
  useEffect(() => {
    if (!mode) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMode(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mode]);

  if (!mode) return null;
  const close = () => {
    setMode(null);
    setFailed(false);
  };
  const welcome = mode === "welcome";
  const first = videos?.[0];

  return (
    <div className="fixed inset-0 z-[70] bg-black/60 flex items-end sm:items-center justify-center sm:p-4" onClick={close}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="training-video-title"
        onClick={(e) => e.stopPropagation()}
        className="bg-white w-full sm:max-w-3xl rounded-t-2xl sm:rounded-2xl max-h-[92vh] overflow-y-auto p-4 sm:p-6"
      >
        <div className="flex items-start justify-between gap-3 mb-1">
          <h2 id="training-video-title" className="flex items-center gap-2 text-lg sm:text-xl font-bold text-gray-900">
            <CirclePlay className="w-6 h-6 text-red-600 shrink-0" aria-hidden="true" />
            {welcome ? "Welcome to AADANT28!" : "Training video"}
          </h2>
          <button type="button" onClick={close} className="w-9 h-9 -mr-2 -mt-1 flex items-center justify-center text-gray-500 shrink-0" aria-label="Close">
            <X className="w-5 h-5" />
          </button>
        </div>
        <p className="text-sm text-gray-500 mb-4">
          {welcome ? "Watch this short training video to learn the app, step by step (in Hindi)." : "Learn the app step by step (in Hindi)."}
        </p>

        {failed ? (
          <p className="text-sm text-red-600 py-6 text-center">Could not load the video. Check your internet and try again.</p>
        ) : !videos ? (
          <div className="aspect-video w-full rounded-xl bg-gray-100 animate-pulse" />
        ) : videos.length === 0 ? (
          <p className="text-gray-500 py-8 text-center">Videos are coming soon.</p>
        ) : welcome && first ? (
          <>
            <TutorialPlayer key={playing ? "on" : "off"} id={first.id} title={first.title} start={playing} />
            <p className="mt-3 font-semibold text-gray-900">{first.title}</p>
            <div className="mt-4 flex flex-wrap gap-2">
              {!playing && (
                <button type="button" onClick={() => setPlaying(true)} className="inline-flex items-center gap-2 h-11 px-5 rounded-lg bg-red-600 hover:bg-red-700 text-white font-semibold">
                  <CirclePlay className="w-5 h-5" aria-hidden="true" /> Watch now
                </button>
              )}
              <button type="button" onClick={close} className="h-11 px-5 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-700 font-medium">
                {playing ? "Close" : "Maybe later"}
              </button>
            </div>
            <p className="mt-3 text-xs text-gray-500">You can watch it any time from the Training video button in the menu.</p>
          </>
        ) : (
          <div className="space-y-6">
            {videos.map((v, i) => (
              <div key={i}>
                <TutorialPlayer id={v.id} title={v.title} />
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                  <p className="font-semibold text-gray-900">{v.title}</p>
                  <a href={youTubeLink(v.id)} target="_blank" rel="noreferrer" className="text-sm font-medium text-[#1558B0] underline">
                    Open in YouTube
                  </a>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
