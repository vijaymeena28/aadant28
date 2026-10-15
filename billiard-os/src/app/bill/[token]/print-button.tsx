"use client";

import { Download } from "lucide-react";

// "Save / Print" — phone pe PDF save ho jaata hai
export function PrintButton() {
  return (
    <button onClick={() => window.print()} className="mt-4 w-full h-11 rounded-xl border border-[#D5E7FB] text-[#1E6FD9] font-semibold flex items-center justify-center gap-2 print:hidden">
      <Download className="w-4 h-4" aria-hidden="true" /> Save as PDF / Print
    </button>
  );
}
