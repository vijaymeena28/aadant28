"use client";

import { useEffect } from "react";

// Khulte hi print dialog — aur ek button (dobara chhapne ke liye)
export function PrintButton() {
  useEffect(() => {
    const t = setTimeout(() => window.print(), 400);
    return () => clearTimeout(t);
  }, []);
  return (
    <button onClick={() => window.print()} className="print:hidden w-full mt-5 py-2.5 rounded-lg bg-[#1E6FD9] text-white font-semibold">
      Print / Save PDF
    </button>
  );
}
