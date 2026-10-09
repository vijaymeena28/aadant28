"use client";

import { useEffect, useState } from "react";
import { Languages } from "lucide-react";
import { toHindi } from "@/lib/dash-hindi";

// Dashboard bhasha — har user ki apni pasand (is phone/browser mein yaad). Default English.
// Hindi chuno toh screen ke button/heading shabdkosh se Hindi ho jaate hain; guest ke naam, room number nahi badalte.

const KEY = "hotelos-dash-lang";
const ATTRS = ["placeholder", "aria-label", "title"];

function skip(el: Element | null) {
  for (let e = el; e; e = e.parentElement) {
    const tag = e.tagName;
    if (tag === "SCRIPT" || tag === "STYLE" || tag === "TEXTAREA" || tag === "CODE") return true;
    if (e.getAttribute("translate") === "no" || (e as HTMLElement).isContentEditable) return true;
  }
  return false;
}

function translateNode(node: Node) {
  if (node.nodeType === Node.TEXT_NODE) {
    if (skip(node.parentElement)) return;
    const hi = toHindi(node.nodeValue ?? "");
    if (hi && hi !== node.nodeValue) node.nodeValue = hi;
    return;
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return;
  const el = node as Element;
  if (skip(el)) return;
  for (const a of ATTRS) {
    const v = el.getAttribute(a);
    if (v) {
      const hi = toHindi(v);
      if (hi && hi !== v) el.setAttribute(a, hi);
    }
  }
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  let n = walker.nextNode();
  while (n) {
    if (n.nodeType === Node.TEXT_NODE) translateNode(n);
    else {
      const e = n as Element;
      for (const a of ATTRS) {
        const v = e.getAttribute(a);
        if (v) {
          const hi = toHindi(v);
          if (hi && hi !== v && !skip(e)) e.setAttribute(a, hi);
        }
      }
    }
    n = walker.nextNode();
  }
}

export function useDashLang() {
  const [lang, setLang] = useState<"en" | "hi">("en");
  useEffect(() => {
    try {
      if (localStorage.getItem(KEY) === "hi") setLang("hi");
    } catch {}
  }, []);
  const change = (l: "en" | "hi") => {
    try {
      localStorage.setItem(KEY, l);
    } catch {}
    // English pe wapas — asli text ke liye page dobara load
    window.location.reload();
  };
  return { lang, change };
}

// Dashboard layout mein ek baar — Hindi ho toh poori screen pe nazar rakhta hai
export function DashTranslator() {
  const { lang } = useDashLang();
  useEffect(() => {
    if (lang !== "hi") return;
    document.documentElement.lang = "hi";
    const mo = new MutationObserver((muts) => {
      for (const m of muts) {
        if (m.type === "characterData") translateNode(m.target);
        else if (m.type === "attributes") translateNode(m.target);
        else m.addedNodes.forEach((n) => translateNode(n));
      }
    });
    // Pehle React ko page "hydrate" kar lene do (server HTML se mel) — warna mismatch error.
    // Page load ke baad thoda ruk ke anuvaad shuru; uske baad ke badlav turant.
    let timer: ReturnType<typeof setTimeout> | undefined;
    const start = () => {
      timer = setTimeout(() => {
        translateNode(document.body);
        mo.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
      }, 400);
    };
    if (document.readyState === "complete") start();
    else window.addEventListener("load", start, { once: true });
    return () => {
      window.removeEventListener("load", start);
      if (timer) clearTimeout(timer);
      mo.disconnect();
    };
  }, [lang]);
  return null;
}

// Sidebar ke neeche — English / हिंदी
export function DashLanguageSwitch({ compact = false }: { compact?: boolean }) {
  const { lang, change } = useDashLang();
  if (compact) {
    return (
      <button
        type="button"
        translate="no"
        onClick={() => change(lang === "hi" ? "en" : "hi")}
        title={lang === "hi" ? "Switch to English" : "हिंदी में बदलें"}
        className="w-full h-9 rounded-lg text-xs font-bold text-gray-600 hover:bg-gray-100 flex items-center justify-center"
      >
        {lang === "hi" ? "EN" : "हिं"}
      </button>
    );
  }
  return (
    <div translate="no" className="flex items-center gap-2" title="Dashboard language">
      <Languages className="w-4 h-4 text-gray-400 shrink-0" aria-hidden="true" />
      {(
        <div className="flex rounded-lg border border-gray-200 overflow-hidden text-xs font-semibold" role="group" aria-label="Dashboard language">
          {([["en", "English"], ["hi", "हिंदी"]] as const).map(([k, l]) => (
            <button key={k} type="button" onClick={() => lang !== k && change(k)} aria-pressed={lang === k} className={`px-2.5 h-7 ${lang === k ? "bg-[#0F2E57] text-white" : "bg-white text-gray-600 hover:bg-gray-50"}`}>
              {l}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
