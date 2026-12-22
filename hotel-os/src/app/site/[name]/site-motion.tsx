"use client";

import { useEffect } from "react";

// Site ki halchal: (1) upar ki patti scroll pe safed, (2) ".site-reveal" wale hisse dikhte hi halke se upar aate hain.
// Kuch render nahi karta. "site-reveal" sirf server se bane hisson pe lagao (client list ke naye item chhupe reh jaayenge).
export function SiteMotion() {
  useEffect(() => {
    const root = document.querySelector<HTMLElement>(".site-root");
    const header = document.getElementById("site-header");
    const onScroll = () => header?.setAttribute("data-scrolled", String(window.scrollY > 48));
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });

    let io: IntersectionObserver | null = null;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (root && !calm && "IntersectionObserver" in window) {
      io = new IntersectionObserver(
        (entries) => {
          for (const e of entries) {
            if (!e.isIntersecting) continue;
            e.target.classList.add("is-in");
            io?.unobserve(e.target);
          }
        },
        { rootMargin: "0px 0px -6% 0px", threshold: 0.06 }
      );
      root.classList.add("site-js");
      root.querySelectorAll(".site-reveal").forEach((el) => io!.observe(el));
    }
    return () => {
      window.removeEventListener("scroll", onScroll);
      io?.disconnect();
      root?.classList.remove("site-js");
    };
  }, []);
  return null;
}
