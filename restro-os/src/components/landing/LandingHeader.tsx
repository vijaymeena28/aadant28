"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Menu, MessageSquare, X } from "lucide-react";
import { FullLogo } from "@/components/Logo";
import { ContactDialog } from "./ContactDialog";
import { BUSINESS_TAB_EVENT, type BusinessTab } from "./BusinessTabs";

const menuLinks = [
  { label: "For Restaurants", href: "/#restaurant" },
  { label: "For Hotels", href: "/hotel-software" },
  { label: "For Billiard Clubs", href: "/billiard-software" },
  { label: "For Gyms", href: "/gym-software" },
  { label: "Features", href: "/#features" },
  { label: "Features guide", href: "/features" },
  { label: "Pricing", href: "/pricing" },
  { label: "About Us", href: "/about" },
  { label: "Careers", href: "/careers" },
  { label: "Contact Us", href: "/contact" },
];

// Log in / Register kahan le jaayein — home page pe Hotel/Billiard tab chuna ho toh woh app (alag app, isliye <a>)
// none = abhi koi business chuna nahi — login / register page pe pehle business chunna padta hai
const AUTH_LINKS = {
  none: { login: "/login", register: "/register", registerLong: "Register your business" },
  restaurant: { login: "/login?b=restaurant", register: "/register?b=restaurant", registerLong: "Register your restaurant" },
  hotel: { login: "/hotel/login", register: "/hotel/register", registerLong: "Register your hotel" },
  billiard: { login: "/billiard/login", register: "/billiard/register", registerLong: "Register your club" },
  gym: { login: "/gym/login", register: "/gym/register", registerLong: "Register your gym" },
};

// Dark blue header — logo left, naam center, login/register + menu right
// initialBusiness = "hotel" / "billiard" — /hotel-software, /billiard-software page pe Log in / Register usi app wala
// Kuch na diya ho toh koi business chuna hua nahi — Log in / Register pe customer khud chunta hai
export function LandingHeader({ initialBusiness = null }: { initialBusiness?: BusinessTab | null } = {}) {
  const [open, setOpen] = useState(false);
  const [contact, setContact] = useState(false);
  const [business, setBusiness] = useState<BusinessTab | null>(initialBusiness);

  useEffect(() => {
    const close = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, []);

  // Home page ka tab (BusinessTabs) — jab tak customer tab na chune, koi business nahi (null)
  useEffect(() => {
    const isTab = (v: unknown): v is BusinessTab => v === "restaurant" || v === "hotel" || v === "billiard" || v === "gym";
    const onTab = (e: Event) => {
      const d = (e as CustomEvent).detail;
      setBusiness(isTab(d) ? d : null);
    };
    window.addEventListener(BUSINESS_TAB_EVENT, onTab);
    // aadant28.in/#hotel ya #billiard link se seedha aaye — tab ka event chhoot bhi jaaye toh bhi
    const hash = window.location.hash.slice(1);
    if (window.location.pathname === "/" && isTab(hash)) setBusiness(hash);
    return () => window.removeEventListener(BUSINESS_TAB_EVENT, onTab);
  }, []);

  const auth = AUTH_LINKS[business ?? "none"];
  // Hotel / Billiard / Gym alag app hain — unke liye poora page load (<a>)
  const AuthLink = !business || business === "restaurant" ? Link : "a";

  return (
    <header className="sticky top-0 z-40 bg-[#0F2E57] text-white shadow-[0_6px_20px_-12px_rgba(11,37,69,0.8)]">
      <div className="mx-auto max-w-6xl h-20 md:h-24 px-4 sm:px-6 grid grid-cols-[1fr_auto_1fr] items-center">
        <Link href="/" className="justify-self-start rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#7DB8F5]" aria-label="AADANT28 home">
          <FullLogo iconClassName="h-11 w-11 sm:h-14 sm:w-14 md:h-[72px] md:w-[72px]" textClassName="text-xl sm:text-2xl md:text-[32px]" />
        </Link>

        <div className="col-start-3 justify-self-end flex items-center gap-1 sm:gap-2">
          <AuthLink href={auth.login} className="hidden sm:inline-block px-3 py-2 text-sm font-medium text-white/90 hover:text-white">
            Log in
          </AuthLink>
          <AuthLink
            href={auth.register}
            className="hidden sm:inline-block px-4 py-2 text-sm font-semibold bg-white text-[#0F2E57] hover:bg-[#E8F3FE] rounded-lg transition"
          >
            Register
          </AuthLink>
          <button
            onClick={() => { setOpen(false); setContact(true); }}
            className="inline-flex items-center gap-1.5 h-10 px-3 rounded-lg text-sm font-semibold text-white border border-white/30 hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#7DB8F5]"
          >
            <MessageSquare size={16} aria-hidden="true" /> Contact Us
          </button>
          <button
            onClick={() => setOpen(!open)}
            aria-label={open ? "Close menu" : "Open menu"}
            aria-expanded={open}
            className="ml-1 w-10 h-10 flex items-center justify-center rounded-lg hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#7DB8F5]"
          >
            {open ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
      </div>

      {open && (
        <>
          <div className="fixed inset-0 top-20 md:top-24 bg-[#0B2545]/30" onClick={() => setOpen(false)} />
          <nav className="absolute right-4 sm:right-6 top-[5.5rem] md:top-[6.5rem] w-64 bg-white text-[#0B2545] rounded-2xl shadow-2xl border border-[#E3EDF7] p-2">
            {menuLinks.map((l) => (
              <a
                key={l.href}
                href={l.href}
                onClick={() => setOpen(false)}
                className="block px-4 py-2.5 rounded-lg text-sm font-medium hover:bg-[#E8F3FE]"
              >
                {l.label}
              </a>
            ))}
            <div className="border-t border-[#E3EDF7] my-2" />
            <AuthLink href={auth.login} className="block px-4 py-2.5 rounded-lg text-sm font-medium hover:bg-[#E8F3FE]">
              Log in
            </AuthLink>
            <AuthLink href={auth.register} className="block mt-1 px-4 py-2.5 rounded-lg text-sm font-semibold text-center text-white bg-[#1E6FD9] hover:bg-[#1558B0]">
              {auth.registerLong}
            </AuthLink>
            {/* AADANT28 ki apni team (developer, editor, sales partner) — business ka login upar wala hai */}
            <a href="/team/login" className="block mt-1 px-4 py-2.5 rounded-lg text-sm font-medium text-[#5B6B82] hover:bg-[#E8F3FE]">
              Team Login
            </a>
          </nav>
        </>
      )}
      {contact && <ContactDialog onClose={() => setContact(false)} />}
    </header>
  );
}
