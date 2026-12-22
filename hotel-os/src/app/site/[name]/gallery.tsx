"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";

// Photos ka grid — photo dabane pe badi khulti hai (Esc band, teer se aage-peeche).
type Photo = { url: string; caption: string | null };

// Pehli photo badi (2x2). Aakhri kuch photos chaudi, taaki grid ke ant mein khaali jagah na bache:
// computer pe 4 khaane ki line (jitne khaane kam pade utni aakhri photos 2 khaane ki), phone pe 2 khaane ki.
function span(i: number, n: number) {
  if (i === 0) return n === 1 ? "col-span-2 row-span-2 md:col-span-4" : "col-span-2 row-span-2";
  if (n === 2) return "col-span-2 row-span-2";
  const extra = (4 - ((4 + n - 1) % 4)) % 4;
  const phone = i === n - 1 && (n - 1) % 2 === 1 ? "col-span-2" : "";
  return `${phone} ${i >= n - extra ? "md:col-span-2" : "md:col-span-1"}`.trim();
}

export function Gallery({ photos, name }: { photos: Photo[]; name: string }) {
  const [open, setOpen] = useState<number | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const lastFocus = useRef<HTMLElement | null>(null);
  const many = photos.length > 1;

  const step = useCallback((by: number) => setOpen((i) => (i == null ? i : (i + by + photos.length) % photos.length)), [photos.length]);

  useEffect(() => {
    if (open == null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(null);
      if (e.key === "ArrowRight") step(1);
      if (e.key === "ArrowLeft") step(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, step]);

  // Khula ho toh peeche ka page na hile; band hone pe focus wapas usi photo pe
  const isOpen = open != null;
  useEffect(() => {
    if (!isOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    return () => {
      document.body.style.overflow = prev;
      lastFocus.current?.focus();
    };
  }, [isOpen]);

  const cur = open == null ? null : photos[open];
  const nav = "absolute top-1/2 -translate-y-1/2 flex h-11 w-11 items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-white/25 focus:outline-none focus-visible:ring-2 focus-visible:ring-white";

  return (
    <>
      <ul className="grid auto-rows-[9.5rem] grid-cols-2 gap-2.5 sm:auto-rows-[12rem] md:grid-cols-4 md:gap-3 lg:auto-rows-[14rem]">
        {photos.map((p, i) => (
          <li key={p.url} className={span(i, photos.length)}>
            <button
              type="button"
              onClick={(e) => {
                lastFocus.current = e.currentTarget;
                setOpen(i);
              }}
              className="group relative block h-full w-full overflow-hidden rounded-2xl bg-slate-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--s-accent)] focus-visible:ring-offset-2"
              aria-label={`Open photo ${i + 1} of ${photos.length}${p.caption ? `: ${p.caption}` : ""}`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.url} alt={p.caption || `${name} photo ${i + 1}`} loading="lazy" className="h-full w-full object-cover transition duration-700 ease-out group-hover:scale-105" />
              {p.caption && (
                <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent px-3 pb-2.5 pt-8 text-left text-xs font-medium text-white">{p.caption}</span>
              )}
            </button>
          </li>
        ))}
      </ul>

      {cur && open != null && (
        <div role="dialog" aria-modal="true" aria-label={`${name} photos`} className="fixed inset-0 z-50 flex flex-col bg-black/95" onClick={() => setOpen(null)}>
          <div className="flex items-center justify-between px-4 py-3 text-sm text-white/80">
            <span aria-live="polite">{open + 1} / {photos.length}</span>
            <button ref={closeRef} type="button" onClick={() => setOpen(null)} className="flex h-11 w-11 items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-white/25 focus:outline-none focus-visible:ring-2 focus-visible:ring-white" aria-label="Close photos">
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
          <div className="relative flex min-h-0 flex-1 items-center justify-center px-3 pb-4 sm:px-16" onClick={(e) => e.stopPropagation()}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={cur.url} alt={cur.caption || `${name} photo ${open + 1}`} className="max-h-full max-w-full rounded-lg object-contain" />
            {many && (
              <>
                <button type="button" onClick={() => step(-1)} className={`${nav} left-2 sm:left-4`} aria-label="Previous photo"><ChevronLeft className="h-6 w-6" aria-hidden="true" /></button>
                <button type="button" onClick={() => step(1)} className={`${nav} right-2 sm:right-4`} aria-label="Next photo"><ChevronRight className="h-6 w-6" aria-hidden="true" /></button>
              </>
            )}
          </div>
          {cur.caption && <p className="px-4 pb-5 text-center text-sm text-white/85">{cur.caption}</p>}
        </div>
      )}
    </>
  );
}
