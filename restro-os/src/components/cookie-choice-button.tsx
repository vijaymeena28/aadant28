"use client";

import { useEffect, useState } from "react";
import { pixelConsent, setPixelConsent, type PixelConsent } from "@/lib/meta-pixel";

// Privacy Policy (Cookies) — visitor apni pasand dekhe aur badle. Pasand hatate hi website pe patti dobara poochhti hai
export function CookieChoiceButton() {
  const [choice, setChoice] = useState<PixelConsent | null | "?">("?");
  useEffect(() => setChoice(pixelConsent()), []);
  if (choice === "?") return null;
  const label = choice === "yes" ? "allowed" : choice === "no" ? "not allowed" : "not chosen yet";
  return (
    <p>
      Your choice on this browser: <strong>{label}</strong>.{" "}
      {choice !== null && (
        <button
          type="button"
          onClick={() => {
            setPixelConsent(null);
            setChoice(null);
          }}
          className="text-[#1E6FD9] underline font-medium"
        >
          Change my choice
        </button>
      )}
      {choice === null && " We will ask you on our website."}
    </p>
  );
}
