"use client";

import { useCallback, useEffect, useRef, useState } from "react";

// Jab tak koi NEW order pending hai (accept/cancel nahi hua) — ring har 3 second bajti rahegi
// + browser tab title mein count dikhao
// Browser pehle click ke bina sound allow nahi karta — isliye "Sound ON" button zaroori hai

const STORAGE_KEY = "restroos-sound";
const RING_EVERY_MS = 3000;

// Tez "tring-tring-tring" — square wave sine se kaafi zyada loud sunayi deti hai
function ring(ctx: AudioContext) {
  const now = ctx.currentTime;
  const master = ctx.createGain();
  master.gain.value = 0.9;
  master.connect(ctx.destination);

  [0, 0.18, 0.36, 0.7, 0.88, 1.06].forEach((offset, i) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "square";
    osc.frequency.value = i % 2 === 0 ? 1320 : 990;
    gain.gain.setValueAtTime(0.0001, now + offset);
    gain.gain.exponentialRampToValueAtTime(0.6, now + offset + 0.01);
    gain.gain.setValueAtTime(0.6, now + offset + 0.12);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.16);
    osc.connect(gain).connect(master);
    osc.start(now + offset);
    osc.stop(now + offset + 0.17);
  });
}

export function useOrderAlert(pendingOrderIds: string[]) {
  const [soundOn, setSoundOn] = useState(false);
  const audioRef = useRef<AudioContext | null>(null);

  useEffect(() => {
    try {
      if (localStorage.getItem(STORAGE_KEY) === "on") setSoundOn(true);
    } catch {}
  }, []);

  const play = useCallback(() => {
    try {
      audioRef.current = audioRef.current || new AudioContext();
      if (audioRef.current.state === "suspended") audioRef.current.resume();
      ring(audioRef.current);
    } catch {}
  }, []);

  const enableSound = useCallback(() => {
    play();
    try {
      localStorage.setItem(STORAGE_KEY, "on");
    } catch {}
    setSoundOn(true);
  }, [play]);

  const disableSound = useCallback(() => {
    try {
      localStorage.setItem(STORAGE_KEY, "off");
    } catch {}
    setSoundOn(false);
  }, []);

  const pendingCount = pendingOrderIds.length;

  // Pending order hai toh ring chalu, sab accept/cancel hote hi band
  useEffect(() => {
    if (!soundOn || pendingCount === 0) return;
    play();
    const interval = setInterval(play, RING_EVERY_MS);
    return () => clearInterval(interval);
  }, [soundOn, pendingCount, play]);

  useEffect(() => {
    const base = document.title.replace(/^\(\d+\) /, "");
    document.title = pendingCount > 0 ? `(${pendingCount}) ${base}` : base;
  }, [pendingCount]);

  useEffect(() => {
    return () => {
      document.title = document.title.replace(/^\(\d+\) /, "");
    };
  }, []);

  // Ek baar ki ghanti (jaise QR se naya game shuru) — lagatar nahi; Sound OFF ho toh nahi
  const ringOnce = useCallback(() => {
    if (soundOn) play();
  }, [soundOn, play]);

  return { soundOn, enableSound, disableSound, ringOnce };
}
