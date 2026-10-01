"use client";

import { useEffect } from "react";

// Page khulte hi print dialog — aur neeche Print/Close buttons (print mein nahi aate)
export function PrintControls({ autoPrint, widthToggleHref, otherWidth }: { autoPrint: boolean; widthToggleHref: string; otherWidth: string }) {
  useEffect(() => {
    if (!autoPrint) return;
    const t = setTimeout(() => window.print(), 300);
    return () => clearTimeout(t);
  }, [autoPrint]);

  return (
    <div className="no-print mt-6 space-y-2 font-sans text-sm">
      <div className="flex gap-2">
        <button onClick={() => window.print()} className="flex-1 py-2 bg-[#1E6FD9] text-white rounded-lg">
          Print
        </button>
        <button onClick={() => window.close()} className="flex-1 py-2 bg-gray-100 rounded-lg">
          Close
        </button>
      </div>
      <a href={widthToggleHref} className="block text-center text-[#1E6FD9]">
        Switch to {otherWidth} paper
      </a>
    </div>
  );
}
