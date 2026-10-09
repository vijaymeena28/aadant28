"use client";

import { useEffect, useRef } from "react";

interface PollingOptions {
  // Tab chhupa ho toh kitne ms pe — null = bilkul band (default)
  hiddenMs?: number | null;
  // false = polling band
  enabled?: boolean;
  // Ye badle toh turant dobara fetch + naya cycle
  key?: string;
}

// Interval pe fn chalao — pichla request khatam hone ke baad hi agla (overlap nahi),
// tab chhupa ho toh ruk jaata hai, tab wapas aate hi turant refresh.
// Isse khula pada tablet raat bhar DB ko jagaaye nahi rakhta.
export function usePolling(fn: () => unknown, ms: number, options: PollingOptions = {}) {
  const { hiddenMs = null, enabled = true, key = "" } = options;
  const fnRef = useRef(fn);
  useEffect(() => {
    fnRef.current = fn;
  });

  useEffect(() => {
    if (!enabled) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let running = false;
    let stopped = false;

    const schedule = () => {
      clearTimeout(timer);
      if (stopped) return;
      const delay = document.hidden ? hiddenMs : ms;
      if (delay != null) timer = setTimeout(tick, delay);
    };

    const tick = async () => {
      if (running || stopped) return;
      running = true;
      try {
        await fnRef.current();
      } catch {
      } finally {
        running = false;
        schedule();
      }
    };

    const onVisibility = () => {
      if (document.hidden) schedule();
      else tick();
    };

    // Pehla fetch agle tick pe — dev (React Strict Mode) mein mount-unmount-mount hota hai,
    // cleanup isse cancel kar deta hai, warna har page pe 2 request jaati
    timer = setTimeout(tick, 0);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [ms, hiddenMs, enabled, key]);
}
