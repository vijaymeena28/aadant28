"use client";

import { useCallback, useEffect, useRef, useState } from "react";

// Naya order / table call aate hi bolkar batao — browser ki apni awaaz (speechSynthesis), koi kharcha nahi.
// Pasand phone mein yaad: off | hi | en

export type VoiceMode = "off" | "hi" | "en";
const KEY = "restroos-voice";

interface SpeakOrder {
  id: string;
  tableLabel: string;
  items: { name: string; quantity: number }[];
}
interface SpeakCall {
  id: string;
  type: string;
  tableLabel: string;
}

const CALL_HI: Record<string, string> = { WAITER: "वेटर को बुलाया है", WATER: "पानी चाहिए", BILL: "बिल चाहिए" };
const CALL_EN: Record<string, string> = { WAITER: "needs a waiter", WATER: "needs water", BILL: "wants the bill" };

// loaded = pehla data aa gaya (usse pehle ke pade orders bole nahi jaate)
export function useVoiceAlerts(orders: SpeakOrder[], calls: SpeakCall[], loaded: boolean) {
  const [mode, setMode] = useState<VoiceMode>("off");
  const seen = useRef<Set<string> | null>(null);
  // Browser mein hi pata chalta hai — server pe false (hydration same rahe)
  const [supported, setSupported] = useState(false);

  useEffect(() => {
    setSupported("speechSynthesis" in window);
    try {
      const v = localStorage.getItem(KEY);
      if (v === "hi" || v === "en") setMode(v);
    } catch {}
  }, []);

  const speak = useCallback(
    (text: string, m: VoiceMode) => {
      if (!supported || m === "off") return;
      const u = new SpeechSynthesisUtterance(text);
      u.lang = m === "hi" ? "hi-IN" : "en-IN";
      const voice = window.speechSynthesis.getVoices().find((v) => v.lang.toLowerCase().startsWith(m === "hi" ? "hi" : "en-in"));
      if (voice) u.voice = voice;
      u.rate = 0.95;
      window.speechSynthesis.speak(u);
    },
    [supported]
  );

  // Off → हिंदी → English → Off; chalu karte hi ek baar bolo (browser ko pehla tap chahiye)
  const cycle = useCallback(() => {
    setMode((m) => {
      const next: VoiceMode = m === "off" ? "hi" : m === "hi" ? "en" : "off";
      try {
        localStorage.setItem(KEY, next);
      } catch {}
      if (next === "hi") speak("आवाज़ चालू है", "hi");
      if (next === "en") speak("Voice alerts on", "en");
      return next;
    });
  }, [speak]);

  useEffect(() => {
    if (!loaded) return;
    const ids = [...orders.map((o) => o.id), ...calls.map((c) => c.id)];
    // Pehli baar — jo pehle se pade hain unhe mat bolo
    if (seen.current === null) {
      seen.current = new Set(ids);
      return;
    }
    const known = seen.current;
    for (const o of orders) {
      if (known.has(o.id)) continue;
      known.add(o.id);
      const items = o.items.map((i) => `${i.quantity} ${i.name}`).join(", ");
      speak(mode === "hi" ? `नया ऑर्डर, टेबल ${o.tableLabel}. ${items}` : `New order, table ${o.tableLabel}. ${items}`, mode);
    }
    for (const c of calls) {
      if (known.has(c.id)) continue;
      known.add(c.id);
      speak(mode === "hi" ? `टेबल ${c.tableLabel}, ${CALL_HI[c.type] ?? "बुला रहे हैं"}` : `Table ${c.tableLabel} ${CALL_EN[c.type] ?? "needs attention"}`, mode);
    }
  }, [orders, calls, mode, speak, loaded]);

  return { mode, cycle, supported };
}
