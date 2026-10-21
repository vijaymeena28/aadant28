import type { Metadata } from "next";
import Image from "next/image";
import { BUSINESS } from "@/lib/business";

// AADANT28 app (PWA) — sirf owner/staff wale pages pe install ho sake
export const metadata: Metadata = {
  manifest: "/billiard/manifest.json",
  appleWebApp: { capable: true, title: "AADANT28", statusBarStyle: "default" },
};


export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-gradient-to-br from-[#E8F3FE] via-white to-[#F6FAFF] flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          {/* Round logo + naam — bina box ke, light background pe dark naam */}
          {/* Home page restro-os (aadant28.in) pe hai — <Link> /billiard jod deta, isliye seedha <a> */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a href="/" className="inline-flex items-center gap-3">
            <Image
              src="/billiard/logo-icon.png"
              alt={`${BUSINESS.brand} logo`}
              width={512}
              height={512}
              className="h-16 w-16 sm:h-[72px] sm:w-[72px]"
              priority
            />
            <span className="font-extrabold tracking-tight leading-none text-[32px] sm:text-4xl text-[#0B2545]">
              AADANT<span className="text-[#1E6FD9]">28</span>
            </span>
          </a>
        </div>
        {children}
      </div>
    </div>
  );
}
