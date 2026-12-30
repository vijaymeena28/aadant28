"use client";

import { useEffect } from "react";
import { toast } from "sonner";
import { FlaskConical } from "lucide-react";

// SHARED (chaaron app mein same file) — AADANT28 team ka common demo account khula ho toh dashboard ke upar patti.
// WhatsApp / SMS / email / call yahan se nahi khulte: sample data ke number kisi asli insaan ke ho sakte hain.
// (Server wali rok: lib/demo-block.ts)
const SEND = /^(sms:|mailto:|tel:|whatsapp:|https?:\/\/(wa\.me|api\.whatsapp\.com|web\.whatsapp\.com)(\/|$))/i;
const off = () => toast.info("WhatsApp, email and calls are turned off in the demo account.");

export function DemoBar() {
  useEffect(() => {
    const open = window.open;
    window.open = (...args: Parameters<typeof window.open>) => {
      if (SEND.test(String(args[0] ?? ""))) {
        off();
        return null;
      }
      return open.apply(window, args);
    };
    const click = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.("a[href]");
      if (a && SEND.test(a.getAttribute("href") || "")) {
        e.preventDefault();
        e.stopPropagation();
        off();
      }
    };
    document.addEventListener("click", click, true);
    return () => {
      window.open = open;
      document.removeEventListener("click", click, true);
    };
  }, []);

  return (
    <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-900 print:hidden">
      <FlaskConical className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span className="flex-1 min-w-[12rem]">
        <b>Demo account.</b> Sample data, shared by the whole AADANT28 team.
      </span>
      {/* Doosri app (/team restaurant app mein) — poora page load */}
      <a href="/team" className="font-semibold underline">
        All demos
      </a>
    </div>
  );
}
